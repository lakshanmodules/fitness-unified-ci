"""openGym's watch relay, and the pairing links that feed it.

Ported from openGym's ``api/watch-relay.js`` and the ``/api/watch/*`` routes in
``api/server.js`` (see ``docs/WATCH_SYNC.md`` and ``docs/ZEPP_OS.md``). A Zepp OS
watch cannot talk to this page directly: it reaches the phone through a "Side
Service" that runs inside the Zepp app, so the two meet in a mailbox on the server:

    the page   --PUT snapshot-->  [ mailbox ]  <--GET snapshot--  Side Service
    the page   <--GET events---   [ mailbox ]  <--POST events---   Side Service

The messages are exactly the Apple Watch's (``web/src/lib/watch-sync.ts``): the
snapshot as the page builds it, the events as the page applies them. Nothing here
interprets either beyond what keeps the mailbox sane (sizes, ids, types); the page
stays the only place that applies them.

A watch link is a token of its own, never a session: it reaches the two ``/box``
routes and nothing else, it is stored only as a SHA-256 (a copy of the database
holds no working token), and it carries a version marker so a new password ends
every watch link. openGym keeps that marker on the user (``sv``); this build has no
such column yet, so the marker is the digest of the current password hash: the same
property for a password change, and a documented gap for "sign out everywhere".

The phone's pairing code (``/api/pair/create`` and ``/api/pair/redeem``) is the
other half of the same file: a code minted from a signed-in browser that the phone
app redeems for its own token.
"""

from __future__ import annotations

import hashlib
import json
import secrets
import uuid
from datetime import datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import JSON, DateTime, ForeignKey, Integer, String, Text, select
from sqlalchemy.orm import Mapped, Session as DbSession, mapped_column

from app.core.db import Base, TimestampMixin, get_db, utcnow
from app.core.security import verify_password
from app.modules.opengym_compat.routes import _current, _public_user, _sign_in
from app.modules.users.models import User

router = APIRouter(prefix="/api", tags=["opengym-watch"])

# The numbers are openGym's own, kept identical so its client behaves as it does there.
WATCH_CODE_TTL = timedelta(minutes=10)
WATCH_IDLE = timedelta(days=90)
WATCH_LINKS_MAX = 5
SNAPSHOT_MAX_BYTES = 64 * 1024
EVENT_MAX_BYTES = 4096
EVENTS_PER_POST = 50
QUEUE_MAX = 500
EVENT_MAX_AGE = timedelta(days=14)
EVENT_TYPES = {"start", "setDone", "setHr", "finish", "discard", "watchStatus", "weighIn"}
# The phone's pairing code: five minutes, like a WebAuthn challenge.
PAIR_TTL = timedelta(minutes=5)

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CODE_LENGTH = 12


def _sha(tag: str, value: str) -> str:
    return hashlib.sha256((tag + value).encode("utf-8")).hexdigest()


def _same_hash(a: str, b: str) -> bool:
    return secrets.compare_digest(a, b)


def _clean(code: Any) -> str:
    """Dashes, spaces and case are how a person types a code, not part of it."""

    if not isinstance(code, str):
        return ""
    return "".join(ch for ch in code.upper() if ch.isalnum())


def _new_code() -> str:
    """Twelve characters from the pairing alphabet (no 0/O/1/I), 60 bits, XXXX-XXXX-XXXX."""

    raw = "".join(secrets.choice(ALPHABET) for _ in range(CODE_LENGTH))
    return raw[:4] + "-" + raw[4:8] + "-" + raw[8:]


def _fail(response: Response, status: int, error: str, code: str | None = None) -> dict:
    response.status_code = status
    return {"error": error, **({"code": code} if code else {})}


def _sv(user: User) -> str:
    """The account's session version: watch links live only as long as it holds.

    openGym stores this on the user and bumps it on a password change and on "sign
    out everywhere". There is no such column here yet, so the digest of the current
    password hash stands in: a new password changes it and ends every link, which is
    the property that matters. A sign-out that does not change the password does not.
    """

    return hashlib.sha256((user.hashed_password or "").encode("utf-8")).hexdigest()


# ------------------------------------------------------------------------ tables


class WatchCode(TimestampMixin, Base):
    """A pairing code, stored hashed, good once and for ten minutes."""

    __tablename__ = "opengym_watch_codes"

    h: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class WatchLink(TimestampMixin, Base):
    """A watch's own token: the hash of it, its name, and when it was last used."""

    __tablename__ = "opengym_watch_links"

    id: Mapped[str] = mapped_column(String(12), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sv: Mapped[str] = mapped_column(String(64), nullable=False)
    h: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(40), nullable=False, default="Zepp OS watch")
    seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class WatchMailbox(TimestampMixin, Base):
    """One profile's mailbox: the page's snapshot, and the events the watch sent."""

    __tablename__ = "opengym_watch_mailboxes"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    snapshot: Mapped[str | None] = mapped_column(Text)
    snap_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    events: Mapped[list] = mapped_column(JSON, default=list, nullable=False)


class PairCode(TimestampMixin, Base):
    """A phone's pairing code, stored hashed, good once and for five minutes."""

    __tablename__ = "opengym_pair_codes"

    h: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


# ------------------------------------------------------------------- bookkeeping


def _box(db: DbSession, user_id: uuid.UUID) -> WatchMailbox:
    row = db.get(WatchMailbox, user_id)
    if row is None:
        row = WatchMailbox(user_id=user_id, snapshot=None, snap_at=None, events=[])
        db.add(row)
        db.flush()
    return row


def _links(db: DbSession, user_id: uuid.UUID) -> list[WatchLink]:
    _prune_links(db)
    return list(
        db.scalars(
            select(WatchLink).where(WatchLink.user_id == user_id).order_by(WatchLink.seen_at)
        ).all()
    )


def _prune_links(db: DbSession) -> None:
    cutoff = utcnow() - WATCH_IDLE
    for row in db.scalars(select(WatchLink).where(WatchLink.seen_at < cutoff)).all():
        db.delete(row)
    db.commit()


def _link_public(row: WatchLink) -> dict[str, Any]:
    return {
        "id": row.id,
        "name": row.name,
        "created": int(row.created_at.timestamp() * 1000) if row.created_at else 0,
        "seen": int(row.seen_at.timestamp() * 1000) if row.seen_at else 0,
    }


def _event_ok(ev: Any) -> bool:
    if not isinstance(ev, dict):
        return False
    ident = ev.get("id")
    if not isinstance(ident, str) or not ident or len(ident) > 80:
        return False
    if ev.get("type") not in EVENT_TYPES:
        return False
    try:
        return len(json.dumps(ev).encode("utf-8")) <= EVENT_MAX_BYTES
    except (TypeError, ValueError):
        return False


def _snapshot_text(value: Any) -> str | None:
    """The page's snapshot, as the JSON text its watches read. None when it is not one."""

    if not isinstance(value, str) or not value:
        return None
    if len(value.encode("utf-8")) > SNAPSHOT_MAX_BYTES:
        return None
    try:
        parsed = json.loads(value)
    except ValueError:
        return None
    if not isinstance(parsed, dict) or isinstance(parsed.get("v"), bool) or not isinstance(parsed.get("v"), (int, float)):
        return None
    return value


def _queued(box: WatchMailbox) -> list[Any]:
    cutoff = utcnow() - EVENT_MAX_AGE
    return [e["ev"] for e in (box.events or []) if _at(e) > cutoff]


def _at(entry: dict) -> datetime:
    raw = entry.get("at")
    if isinstance(raw, str):
        try:
            return datetime.fromisoformat(raw)
        except ValueError:
            return utcnow() - EVENT_MAX_AGE * 2
    return utcnow() - EVENT_MAX_AGE * 2


def _push_events(box: WatchMailbox, events: Any) -> list[str]:
    """Queue a watch's events. -> the ids it may forget (queued now, queued before, refused)."""

    done: list[str] = []
    if not isinstance(events, list):
        return done
    cutoff = utcnow() - EVENT_MAX_AGE
    box.events = [e for e in (box.events or []) if isinstance(e, dict) and _at(e) > cutoff]
    have = {e.get("id") for e in box.events}
    for ev in events[:EVENTS_PER_POST]:
        ident = ev.get("id") if isinstance(ev, dict) else None
        if not _event_ok(ev):
            if isinstance(ident, str) and len(ident) <= 80:
                done.append(ident)
            continue
        if ident in have:
            done.append(ident)
            continue
        if len(box.events) >= QUEUE_MAX:
            break
        box.events.append({"id": ident, "at": utcnow().isoformat(), "ev": ev})
        have.add(ident)
        done.append(ident)
    return done


def _watch_link_for(db: DbSession, request: Request) -> WatchLink | None:
    """The link a request's `Authorization: Bearer ogw_…` stands for, or None."""

    auth = request.headers.get("authorization") or ""
    if not auth.lower().startswith("bearer "):
        return None
    token = auth[7:].strip()
    if not token.startswith("ogw_") or len(token) > 100:
        return None
    h = _sha("opengym-watch:", token)
    row = db.scalar(select(WatchLink).where(WatchLink.h == h))
    if row is None or not _same_hash(row.h, h):
        return None
    if utcnow() - row.seen_at >= WATCH_IDLE:
        return None
    user = db.get(User, row.user_id)
    if user is None or not user.is_active or user.deleted_at is not None:
        return None
    if _sv(user) != row.sv:
        return None
    if utcnow() - row.seen_at > timedelta(hours=1):
        row.seen_at = utcnow()
        db.add(row)
        db.commit()
    return row


# ---------------------------------------------------------------------- payloads


class CodeIn(BaseModel):
    code: str | None = None
    name: str | None = None


class SnapshotIn(BaseModel):
    """The page's snapshot, sent as ``{"json": "<text>"}`` as openGym's client sends it."""

    model_config = ConfigDict(populate_by_name=True)

    json_text: Any = Field(default=None, alias="json")


class AckIn(BaseModel):
    ids: Any = None


class EventsIn(BaseModel):
    events: Any = None


class UnlinkIn(BaseModel):
    id: str | None = None


class ProofIn(BaseModel):
    # ProveOwner posts the current password as {current}; the older shape is {password}.
    current: str | None = None
    password: str | None = None


# ------------------------------------------------------------------------ routes


@router.post("/watch/pair")
def watch_pair(
    request: Request, response: Response, db: Annotated[DbSession, Depends(get_db)]
) -> dict[str, Any]:
    """A code the Zepp app's openGym settings page redeems for a watch token."""

    user = _current(request, db)
    if user is None:
        return _fail(response, 401, "not signed in")
    for row in db.scalars(select(WatchCode).where(WatchCode.user_id == user.id)).all():
        db.delete(row)
    code = _new_code()
    expires = utcnow() + WATCH_CODE_TTL
    db.add(WatchCode(h=_sha("opengym-watch-code:", _clean(code)), user_id=user.id, expires_at=expires))
    db.commit()
    return {"code": code, "exp": int(expires.timestamp() * 1000)}


@router.post("/watch/redeem")
def watch_redeem(
    payload: CodeIn, request: Request, response: Response, db: Annotated[DbSession, Depends(get_db)]
) -> dict[str, Any]:
    """The watch's Side Service trades the code for its own token. No session needed."""

    cleaned = _clean(payload.code)
    if len(cleaned) != CODE_LENGTH:
        return _fail(response, 400, "invalid or expired code", "pair-invalid")
    h = _sha("opengym-watch-code:", cleaned)
    row = db.get(WatchCode, h)
    if row is None:
        return _fail(response, 400, "invalid or expired code", "pair-invalid")
    db.delete(row)
    db.commit()
    if row.expires_at < utcnow():
        return _fail(response, 400, "invalid or expired code", "pair-invalid")
    user = db.get(User, row.user_id)
    if user is None or not user.is_active or user.deleted_at is not None:
        return _fail(response, 400, "invalid or expired code", "pair-invalid")

    _prune_links(db)
    mine = _links(db, user.id)
    for extra in mine[: max(0, len(mine) - WATCH_LINKS_MAX + 1)]:
        db.delete(extra)
    token = "ogw_" + secrets.token_urlsafe(32)
    link = WatchLink(
        id=secrets.token_hex(6),
        user_id=user.id,
        sv=_sv(user),
        h=_sha("opengym-watch:", token),
        name=(payload.name or "").strip()[:40] or "Zepp OS watch",
        seen_at=utcnow(),
    )
    db.add(link)
    db.commit()
    return {"token": token, "id": link.id, "name": user.username or ""}


@router.get("/watch/links")
def watch_links(
    request: Request, response: Response, db: Annotated[DbSession, Depends(get_db)]
) -> dict[str, Any]:
    user = _current(request, db)
    if user is None:
        return _fail(response, 401, "not signed in")
    return {"links": [_link_public(row) for row in _links(db, user.id)]}


@router.post("/watch/unlink")
def watch_unlink(
    payload: UnlinkIn, request: Request, response: Response, db: Annotated[DbSession, Depends(get_db)]
) -> dict[str, Any]:
    user = _current(request, db)
    if user is None:
        return _fail(response, 401, "not signed in")
    rows = _links(db, user.id)
    for row in rows:
        if payload.id is None or row.id == payload.id:
            db.delete(row)
    db.commit()
    left = _links(db, user.id)
    if not left:
        box = db.get(WatchMailbox, user.id)
        if box is not None:
            db.delete(box)
            db.commit()
    return {"ok": True, "links": [_link_public(row) for row in left]}


@router.put("/watch/snapshot")
def watch_snapshot(
    payload: SnapshotIn, request: Request, response: Response, db: Annotated[DbSession, Depends(get_db)]
) -> dict[str, Any]:
    """The page's snapshot, for the watches to read. Refused with 409 when nothing is paired."""

    user = _current(request, db)
    if user is None:
        return _fail(response, 401, "not signed in")
    if not _links(db, user.id):
        return _fail(response, 409, "no watch paired", "no-watch")
    text = _snapshot_text(payload.json_text)
    if text is None:
        return _fail(response, 400, "not a snapshot")
    box = _box(db, user.id)
    box.snapshot = text
    box.snap_at = utcnow()
    db.add(box)
    db.commit()
    return {"ok": True}


@router.get("/watch/events")
def watch_events(
    request: Request, response: Response, db: Annotated[DbSession, Depends(get_db)]
) -> dict[str, Any]:
    """What the watch sent, for the page to apply. Says how many watches are paired."""

    user = _current(request, db)
    if user is None:
        return _fail(response, 401, "not signed in")
    links = _links(db, user.id)
    seen = max((int(row.seen_at.timestamp() * 1000) for row in links), default=0)
    if not links:
        return {"events": [], "paired": 0, "seen": 0}
    box = _box(db, user.id)
    db.commit()
    return {"events": _queued(box), "paired": len(links), "seen": seen}


@router.post("/watch/ack")
def watch_ack(
    payload: AckIn, request: Request, response: Response, db: Annotated[DbSession, Depends(get_db)]
) -> dict[str, Any]:
    user = _current(request, db)
    if user is None:
        return _fail(response, 401, "not signed in")
    box = _box(db, user.id)
    if isinstance(payload.ids, list):
        gone = {x for x in payload.ids if isinstance(x, str)}
        box.events = [e for e in (box.events or []) if e.get("id") not in gone]
        db.add(box)
        db.commit()
    return {"ok": True}


@router.get("/watch/box")
def watch_box(
    request: Request, response: Response, db: Annotated[DbSession, Depends(get_db)]
) -> dict[str, Any]:
    """The watch's side: the page's snapshot, with the watch's own token."""

    link = _watch_link_for(db, request)
    if link is None:
        return _fail(response, 401, "not paired", "watch-unpaired")
    box = db.get(WatchMailbox, link.user_id)
    return {
        "json": box.snapshot if box else None,
        "at": int(box.snap_at.timestamp() * 1000) if box and box.snap_at else 0,
    }


@router.post("/watch/box")
def watch_box_post(
    payload: EventsIn, request: Request, response: Response, db: Annotated[DbSession, Depends(get_db)]
) -> dict[str, Any]:
    """The watch's side: its events, queued for the page."""

    link = _watch_link_for(db, request)
    if link is None:
        return _fail(response, 401, "not paired", "watch-unpaired")
    box = _box(db, link.user_id)
    accepted = _push_events(box, payload.events)
    db.add(box)
    db.commit()
    return {
        "accepted": accepted,
        "json": box.snapshot,
        "at": int(box.snap_at.timestamp() * 1000) if box.snap_at else 0,
    }


@router.post("/pair/create")
def pair_create(
    payload: ProofIn, request: Request, response: Response, db: Annotated[DbSession, Depends(get_db)]
) -> dict[str, Any]:
    """The code the phone app redeems for its own token.

    Asks the proof a device link asks (the password, when the profile has one): a
    session alone may be a cookie someone walked off with, and a phone token outlives
    it. One live code per profile.
    """

    user = _current(request, db)
    if user is None:
        return _fail(response, 401, "not signed in")
    proof = payload.current or payload.password
    if user.hashed_password and not (
        proof and verify_password(proof, user.hashed_password)
    ):
        return _fail(response, 403, "that is not your password", "bad-proof")
    for row in db.scalars(select(PairCode).where(PairCode.user_id == user.id)).all():
        db.delete(row)
    code = _new_code()
    db.add(PairCode(h=_sha("opengym-pair:", _clean(code)), user_id=user.id, expires_at=utcnow() + PAIR_TTL))
    db.commit()
    return {"code": code}


@router.post("/pair/redeem")
def pair_redeem(
    payload: CodeIn, request: Request, response: Response, db: Annotated[DbSession, Depends(get_db)]
) -> dict[str, Any]:
    """The phone trades the code for its own session. No session needed: the code is it."""

    cleaned = _clean(payload.code)
    if len(cleaned) != CODE_LENGTH:
        return _fail(response, 400, "invalid or expired code", "pair-invalid")
    h = _sha("opengym-pair:", cleaned)
    row = db.get(PairCode, h)
    if row is None:
        return _fail(response, 400, "invalid or expired code", "pair-invalid")
    db.delete(row)
    db.commit()
    if row.expires_at < utcnow():
        return _fail(response, 400, "invalid or expired code", "pair-invalid")
    user = db.get(User, row.user_id)
    if user is None or not user.is_active or user.deleted_at is not None:
        return _fail(response, 400, "invalid or expired code", "pair-invalid")
    token = _sign_in(db, user, response)
    return {"token": token, "user": _public_user(user)}
