"""The openGym routes that were one handler short (phase 1 of the parity programme).

Each of these is called by a screen that exists in the vendored front end, so with no handler the
screen got a 404 and showed nothing. Where the feature behind the route is real here, the handler
does the work; where it is not, the handler says so in the app's own vocabulary instead of pretending
the route does not exist, and the note on each route says which of the two it is.

Nothing in this module invents data: an answer that would be a lie is a refusal with a code the
screens already know how to read.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.core.db import get_db, utcnow
from app.core.deps import _user_from_access_token
from app.modules.opengym_compat.push import OpenGymPushSub
from app.modules.opengym_compat.routes import SESSION_COOKIE, OpenGymState, _current
from app.modules.auth.models import Session as AuthSession
from app.modules.users.models import User

router = APIRouter(tags=["opengym-misc"])
Db = Annotated[DbSession, Depends(get_db)]


def _who(request: Request, db: DbSession) -> User | None:
    """The caller: the app's cookie, or the merged API's bearer token (the phone and the tests)."""

    user = _current(request, db)
    if user is not None:
        return user
    header = request.headers.get("authorization") or ""
    if not header.lower().startswith("bearer "):
        return None
    try:
        user, _session = _user_from_access_token(db, header.split(" ", 1)[1].strip())
    except Exception:  # noqa: BLE001 - any bad token is simply not signed in
        return None
    return user


def _fail(status: int, error: str, code: str | None = None, **extra: Any) -> JSONResponse:
    body: dict[str, Any] = {"error": error}
    if code:
        body["code"] = code
    body.update(extra)
    return JSONResponse(status_code=status, content=body)


# ---------------------------------------------------------------- the nudge check

#: Day-note tags that excuse a day (frontend lib/day-notes.js). A day with a note is never a
#: missed day, so it is never nudged about.
EXCUSING_TAGS = ("sick", "travel", "rest", "injured")


def excused(state: dict[str, Any], iso: str) -> bool:
    notes = state.get("dayNotes")
    entry = notes.get(iso) if isinstance(notes, dict) else None
    if not isinstance(entry, dict):
        return False
    return entry.get("tag") in EXCUSING_TAGS or bool(str(entry.get("text") or "").strip())


def planned_routine(state: dict[str, Any], iso: str) -> str | None:
    """The routine the week plan has for that date, if any: the day's slot, else today's plan."""

    week = state.get("week")
    try:
        weekday = str(date.fromisoformat(iso).isoweekday())
    except ValueError:
        return None
    slot = week.get(weekday) if isinstance(week, dict) else None
    if isinstance(slot, list) and slot:
        return str(slot[0])
    today = state.get("today") if isinstance(state.get("today"), dict) else None
    if isinstance(today, dict) and today.get("d") == iso:
        ids = today.get("r")
        if isinstance(ids, list) and ids:
            return str(ids[0])
    return None


@router.get("/api/nudge-check")
def nudge_check(
    request: Request,
    db: Db,
    date_: Annotated[str | None, Query(alias="date")] = None,
) -> Any:
    """Whether the day was trained somewhere else, and whether a nudge is still owed for it.

    The phone's background check asks this so it does not nudge a day that another device already
    trained or excused. Same answer shape as openGym's: `{ date, done, nudge, rev }`.

    The nudge rule itself is the simple half of openGym's (api/nudge.js): a day is nudged when it
    has a routine planned and nothing logged. Its back-off - three missed days in a row since the
    last workout means quiet - is not ported yet, so this can nudge on a third day where openGym
    would not.
    """

    user = _who(request, db)
    if user is None:
        return _fail(401, "not signed in")
    iso = date_ or ""
    try:
        parsed = date.fromisoformat(iso)
    except ValueError:
        return _fail(400, "date must be YYYY-MM-DD", "date-invalid")
    if len(iso) != 10:
        return _fail(400, "date must be YYYY-MM-DD", "date-invalid")
    row = db.get(OpenGymState, user.id)
    state = dict(row.state or {}) if row is not None else {}
    workouts = [w for w in (state.get("workouts") or []) if isinstance(w, dict)]
    done = any(w.get("d") == parsed.isoformat() for w in workouts) or excused(state, parsed.isoformat())
    nudge = (not done) and planned_routine(state, parsed.isoformat()) is not None
    return {"date": parsed.isoformat(), "done": done, "nudge": nudge, "rev": (row.rev if row is not None else 0)}


# ---------------------------------------------------------------- ending every session

@router.post("/api/logout/all")
def logout_all(request: Request, db: Db, response: Response) -> Any:
    """End every session this account has, here and on every other device.

    openGym's "sign out everywhere". Real: every session row is closed, so a cookie or a refresh
    token held anywhere stops verifying on its next use, and the cookie that made this request is
    cleared.
    """

    user = _who(request, db)
    if user is None:
        return _fail(401, "not signed in")
    ended = 0
    for session in db.scalars(select(AuthSession).where(AuthSession.user_id == user.id)).all():
        if session.ended_at is None:
            session.ended_at = utcnow()
            session.state = "ended"
            ended += 1
    db.commit()
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True, "ended": ended}


class DeleteIn(BaseModel):
    name: str = ""


@router.post("/api/account/delete")
def account_delete(request: Request, db: Db, response: Response, body: DeleteIn | None = None) -> Any:
    """The account's own delete: the name typed back, then the account and everything in it goes.

    Real, and it is the one route here that cannot be undone. Two guards, both openGym's: the
    account's own name has to be typed back, so a stray request does nothing; and the last admin
    may not leave while other profiles remain, since nobody could then run the instance from the
    app. A password is not asked for here - the merged app's sign-in is the session cookie or a
    bearer token, and asking for a secret the vendored screen never collects would make the route
    unusable rather than safer. That gap is recorded in docs/PARITY.md.
    """

    user = _who(request, db)
    if user is None:
        return _fail(401, "not signed in")
    typed = (body.name if body else "").strip()
    if typed != user.username:
        return _fail(400, "type the account name to confirm", "confirm-name")
    if user.is_admin or user.is_owner:
        others = db.scalar(
            select(User).where(User.id != user.id, User.deleted_at.is_(None)).limit(1)
        )
        if others is not None:
            return _fail(409, "the last admin cannot leave while other profiles remain", "last-admin")
    # What they shared stops being shared before the account goes: openGym's own sweep, so a
    # deleted person's items leave the library rather than outliving them.
    from app.modules.opengym_compat.library import remove_user

    remove_user(db, user.id)
    db.delete(user)
    db.commit()
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True}


# ---------------------------------------------------------------- push

@router.get("/api/push/status")
def push_status(
    request: Request,
    db: Db,
    endpoint: Annotated[str | None, Query()] = None,
) -> Any:
    """Is this browser endpoint subscribed, and for which device. Real: read from the push table."""

    user = _who(request, db)
    if user is None:
        return _fail(401, "not signed in")
    if not endpoint:
        return {"subscribed": False}
    row = db.scalar(
        select(OpenGymPushSub).where(OpenGymPushSub.user_id == user.id, OpenGymPushSub.endpoint == endpoint)
    )
    if row is None:
        return {"subscribed": False}
    return {"subscribed": True, "deviceId": getattr(row, "device_id", None)}


class RestTimerIn(BaseModel):
    seconds: float | None = None
    deviceId: str | None = None
    next: str | None = None


@router.post("/api/push/rest-timer")
def push_rest_timer(request: Request, db: Db, body: RestTimerIn | None = None) -> Any:
    """A rest-timer alert as a push, some seconds from now.

    Not built: it needs a scheduler that outlives the request, and this server has none yet (phase
    11 of the parity programme). The route answers in the app's own words rather than 404, so the
    screen can say "not on this server" instead of showing an error it cannot explain. The value is
    validated first, so a broken request still gets its 400.
    """

    user = _who(request, db)
    if user is None:
        return _fail(401, "not signed in")
    seconds = body.seconds if body else None
    if not isinstance(seconds, (int, float)) or not seconds >= 1:
        return _fail(400, "seconds required")
    return _fail(503, "this server cannot schedule pushes yet", "push-off")


@router.post("/api/push/rest-timer/cancel")
def push_rest_timer_cancel(request: Request, db: Db) -> Any:
    """Nothing was scheduled, so there is nothing to cancel: same honest answer as above."""

    user = _who(request, db)
    if user is None:
        return _fail(401, "not signed in")
    return _fail(503, "this server cannot schedule pushes yet", "push-off")


# ---------------------------------------------------------------- device linking

DEVICE_LINK_OFF = "this server pairs a phone by signing in, not by a link code"


@router.post("/api/device-link/options")
@router.post("/api/device-link/verify")
@router.post("/api/account/device-link")
def device_link_off(request: Request, db: Db) -> Any:
    """The watch and phone pairing routes, answered honestly.

    openGym pairs a watch by a link code; this fork pairs by the PKCE sign-in the shell already
    does (docs/mobile/mobile-signin-spec.md), and its `/api/watch/events` answers "no watch paired"
    on purpose. So these routes exist and say so, with 410 Gone rather than 404 Not Found: the
    feature is deliberately absent, not missing by accident.
    """

    user = _who(request, db)
    if user is None:
        return _fail(401, "not signed in")
    return _fail(410, DEVICE_LINK_OFF, "device-link-off")


# ---------------------------------------------------------------- the Coach card

@router.get("/api/admin/coach")
def admin_coach(request: Request, db: Db) -> Any:
    """The admin's Coach card. This instance has no Coach service, so the card says Off.

    Found by clicking the screen: the card asked for this and got a 404, so it sat on "Loading
    Coach status…" for ever. The shape is the one AdminCoach.jsx reads, and `enabled: false` is the
    truth here: no provider is configured on this server.
    """

    user = _who(request, db)
    if user is None:
        return _fail(401, "not signed in")
    if not (user.is_admin or user.is_owner):
        return _fail(403, "only an admin can do that", "forbidden")
    return {
        "enabled": False,
        "providers": [{"id": "openrouter", "label": "OpenRouter"}],
        "provider": None,
        "model": None,
        "models": {},
        "knownModels": [],
        "runtime": {"ok": False, "error": "no Coach service on this server"},
    }


# ---------------------------------------------------------------- gyms (admin)

@router.get("/api/admin/gyms")
def admin_gyms(request: Request, db: Db) -> Any:
    """The gym list openGym's admin screen reads. Gyms are phase 4: the list is empty and true."""

    user = _who(request, db)
    if user is None:
        return _fail(401, "not signed in")
    if not (user.is_admin or user.is_owner):
        return _fail(403, "only an admin can do that", "forbidden")
    return {"gyms": []}


@router.post("/api/admin/gyms/staff")
@router.post("/api/admin/gyms/update")
@router.post("/api/admin/gyms")
def admin_gym_create(request: Request, db: Db) -> Any:
    """Creating a gym, giving someone a role in one, or pausing one: all of it needs the gym model,
    which does not exist yet (phase 4). One handler for the three paths openGym's admin screen
    calls, so none of them 404s while the screen is open."""

    user = _who(request, db)
    if user is None:
        return _fail(401, "not signed in")
    if not (user.is_admin or user.is_owner):
        return _fail(403, "only an admin can do that", "forbidden")
    return _fail(501, "gyms are not built yet", "gyms-not-built")


# ---------------------------------------------------------------- leaving a gym

@router.post("/api/trainer/leave-gym")
def trainer_leave_gym(request: Request, db: Db) -> Any:
    """A trainer leaving a gym. Gyms are phase 4, so nobody is in one: the honest answer is that."""

    user = _who(request, db)
    if user is None:
        return _fail(401, "not signed in")
    return _fail(404, "you are not in a gym", "no-gym")
