"""The community library: openGym's ``/api/shared`` and its moderation routes.

Ported from openGym's ``api/library/{routes,store,clean,moderation}.js`` (AGPL-3.0, reused with
its author's written permission; see NOTICE.md). The rules are openGym's own, kept on purpose so
its client cannot tell the difference: a per-item consent before anything is shared, a browse
list that only ever shows what the viewer may see, an import that copies the files into the
importer's own folder, reports that can hide an item by themselves, and an admin's approve,
hide, restore, remove and ban.

What is ours rather than a port:

* the store is a table (``shared_items``) rather than one JSON file, so the same item cannot be
  lost by two writers;
* files are the profile's own uploads (``/api/media/{hash}``), which is where openGym keeps
  them too, so an import is a copy between two folders on the same disk;
* with ``FU_LIBRARY`` off (the default, as openGym ships it) every route answers 404
  ``sharing-off`` and ``/api/config`` says nothing about the library.

Ported as well: the per-account request budgets (429 ``rate-limited``, one window per budget
per profile, in this process - openGym's are in-memory too), the metadata check that refuses a
photo still carrying EXIF (``library_media.py``, from ``library/metadata.js``), and the sweep an
account deletion runs (``remove_user``) so what a deleted person shared stops being shared.
Gyms are not built in this build, so an item naming a gym is refused with ``gyms-not-built``
instead of pretending to check membership.
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import JSON, Boolean, ForeignKey, Integer, String, select
from sqlalchemy.orm import Mapped, Session as DbSession, mapped_column

from app.core.config import get_settings
from app.core.db import Base, TimestampMixin, get_db, utcnow
from app.modules.opengym_compat.media import HASH_RE, find_file
from app.modules.opengym_compat.misc import _who
from app.modules.sharing.consent import consent_current, consent_hash, current_consent, language_of
from app.modules.users.models import User

router = APIRouter(tags=["opengym-library"])
Db = Annotated[DbSession, Depends(get_db)]

# openGym's own lists (library/config.js).
BASE_TYPES = ["sound", "exercise", "plan", "equipment", "tip", "look", "measures", "avatar"]
PERSONAL_TYPES = ["photo", "formvideo", "progress"]
ALL_TYPES = BASE_TYPES + PERSONAL_TYPES
TEXT = {"title": 60, "desc": 500, "tip": 500, "note": 300}
REPORT_REASONS = ["spam", "offensive", "not-theirs", "licensed", "personal", "other"]
PAGE = 50
MB = 1024 * 1024

EXT_MIME = {
    "jpg": "image/jpeg", "png": "image/png", "webp": "image/webp", "gif": "image/gif",
    "mp4": "video/mp4", "mov": "video/quicktime", "webm": "video/webm", "wav": "audio/wav",
}
KIND_OF = {
    "image/jpeg": "image", "image/png": "image", "image/webp": "image", "image/gif": "gif",
    "video/mp4": "video", "video/quicktime": "video", "video/webm": "video", "audio/wav": "audio",
}
KINDS_FOR = {
    "sound": ["audio"], "exercise": ["image", "gif", "video"], "avatar": ["image"],
    "photo": ["image", "gif", "video"], "progress": ["image"], "formvideo": ["video", "image"],
}


# --- the store -------------------------------------------------------------------------------


class SharedItem(TimestampMixin, Base):
    """One thing a person shared: the cleaned payload, its file hashes, and its moderation state."""

    __tablename__ = "shared_items"

    id: Mapped[str] = mapped_column(String(24), primary_key=True)
    owner_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    type: Mapped[str] = mapped_column(String(16), nullable=False)
    gym_id: Mapped[str | None] = mapped_column(String(32))
    src: Mapped[str | None] = mapped_column(String(80))
    title: Mapped[str] = mapped_column(String(60), default="", nullable=False)
    desc: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    lang: Mapped[str] = mapped_column(String(16), default="en", nullable=False)
    payload: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    media: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    rev: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[str] = mapped_column(String(12), default="live", nullable=False, index=True)
    imports: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    importers: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    copies: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    reports: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    consent: Mapped[dict | None] = mapped_column(JSON, default=None)
    mod: Mapped[dict | None] = mapped_column(JSON, default=None)


class ShareBan(TimestampMixin, Base):
    """A person who may not share on this server (openGym's ``user.share.banned``)."""

    __tablename__ = "share_bans"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    banned: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    reason: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    at: Mapped[datetime] = mapped_column(default=utcnow, nullable=False)


class BlockedMedia(Base):
    """Bytes an admin removed from the library: never served, never shareable again."""

    __tablename__ = "share_blocked_media"

    hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    at: Mapped[datetime] = mapped_column(default=utcnow, nullable=False)


# --- cleaning (library/clean.js) -------------------------------------------------------------


class LibraryError(Exception):
    def __init__(self, status: int, code: str, message: str, extra: dict | None = None):
        super().__init__(message or code)
        self.status, self.code, self.message, self.extra = status, code, message, extra or {}


def _bad(code: str, message: str, status: int = 400) -> LibraryError:
    return LibraryError(status, code, message)


STRIP = re.compile(r"[\u0000-\u0008\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]")
LANG_RE = re.compile(r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$")
ID_RE = re.compile(r"^[A-Za-z0-9_.:-]{1,64}$")
HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
ICON_RE = re.compile(r"^[A-Za-z][A-Za-z0-9]{0,23}$")
URL_RE = re.compile(r"^https?://[^\s]+$")
FORBIDDEN = {"__proto__", "constructor", "prototype"}
MIME_KIND = KIND_OF


def clean_text(value: Any, limit: int, *, lines: bool = False) -> str:
    if not isinstance(value, str):
        return ""
    text = STRIP.sub("", value)
    if lines:
        text = re.sub(r"\r\n?", "\n", text)
        text = re.sub(r"\n{3,}", "\n\n", text)
    else:
        text = re.sub(r"\s+", " ", text)
    return text.strip()[:limit]


def clean_lang(value: Any) -> str:
    return value if isinstance(value, str) and LANG_RE.match(value) else "en"


def clean_url(value: Any) -> str:
    if not isinstance(value, str) or not value.strip():
        return ""
    text = value.strip()
    return text if URL_RE.match(text) and len(text) <= 2048 else ""


def _int_in(value: Any, low: int, high: int) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and low <= value <= high


def clean_json(value: Any, *, depth: int = 8, max_list: int = 500, max_keys: int = 200,
               max_string: int = 2000, level: int = 0) -> Any:
    """Plain JSON, rebuilt: strings cleaned, numbers finite, depth, keys and lists bounded."""

    if level > depth:
        raise _bad("bad-payload", "that is nested too deeply")
    if value is None or isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        if value != value or value in (float("inf"), float("-inf")):
            raise _bad("bad-payload", "numbers only")
        return value
    if isinstance(value, str):
        return clean_text(value, max_string, lines=True)
    if isinstance(value, list):
        if len(value) > max_list:
            raise _bad("bad-payload", "that list is too long")
        return [clean_json(x, depth=depth, max_list=max_list, max_keys=max_keys,
                           max_string=max_string, level=level + 1) for x in value]
    if isinstance(value, dict):
        if len(value) > max_keys:
            raise _bad("bad-payload", "too many fields")
        out: dict[str, Any] = {}
        for key, item in value.items():
            if key in FORBIDDEN or len(key) > 64:
                continue
            out[key] = clean_json(item, depth=depth, max_list=max_list, max_keys=max_keys,
                                  max_string=max_string, level=level + 1)
        return out
    raise _bad("bad-payload", "plain data only")


def clean_ref(ref: Any) -> dict | None:
    """A media reference as the client keeps it (frontend/src/lib/media-refs.js), or None."""

    if not isinstance(ref, dict):
        return None
    digest = ref.get("hash")
    if not isinstance(digest, str) or not HASH_RE.match(digest):
        return None
    kind = MIME_KIND.get(ref.get("mime"))
    if not kind or ref.get("kind") != kind:
        return None
    if not _int_in(ref.get("size"), 1, 200 * 1024 * 1024):
        return None
    if not _int_in(ref.get("width"), 1, 16384) or not _int_in(ref.get("height"), 1, 16384):
        return None
    out: dict[str, Any] = {
        "kind": kind, "hash": digest, "mime": ref["mime"],
        "size": ref["size"], "width": ref["width"], "height": ref["height"],
    }
    dur = ref.get("dur")
    if isinstance(dur, (int, float)) and 0 <= dur <= 3600:
        out["dur"] = round(float(dur), 1)
    codec = ref.get("codec")
    if kind == "video" and isinstance(codec, str) and re.match(r"^[a-z0-9]{2,8}$", codec):
        out["codec"] = codec
    poster = ref.get("poster")
    if (isinstance(poster, dict) and isinstance(poster.get("hash"), str)
            and HASH_RE.match(poster["hash"])
            and poster.get("mime") in ("image/webp", "image/jpeg")
            and _int_in(poster.get("size"), 1, 200 * 1024 * 1024)
            and _int_in(poster.get("width"), 1, 16384)
            and _int_in(poster.get("height"), 1, 16384)):
        out["poster"] = {k: poster[k] for k in ("hash", "mime", "size", "width", "height")}
    return out


def refs_of(payload: Any) -> list[str]:
    """Every file hash a cleaned payload names, in order, once."""

    out: list[str] = []

    def walk(value: Any, depth: int) -> None:
        if not isinstance(value, (dict, list)) or depth > 12:
            return
        if isinstance(value, list):
            for item in value:
                walk(item, depth + 1)
            return
        digest = value.get("hash")
        if isinstance(digest, str) and HASH_RE.match(digest) and isinstance(value.get("mime"), str):
            if digest not in out:
                out.append(digest)
            poster = value.get("poster")
            if isinstance(poster, dict) and isinstance(poster.get("hash"), str):
                if HASH_RE.match(poster["hash"]) and poster["hash"] not in out:
                    out.append(poster["hash"])
            return
        for item in value.values():
            walk(item, depth + 1)

    walk(payload, 0)
    return out


def ref_objects(payload: Any) -> list[dict]:
    """Every ref object in a payload, for the size and type checks against the stored file."""

    out: list[dict] = []

    def walk(value: Any, depth: int) -> None:
        if not isinstance(value, (dict, list)) or depth > 12:
            return
        if isinstance(value, list):
            for item in value:
                walk(item, depth + 1)
            return
        digest = value.get("hash")
        if isinstance(digest, str) and HASH_RE.match(digest) and isinstance(value.get("mime"), str):
            out.append(value)
            poster = value.get("poster")
            if isinstance(poster, dict) and isinstance(poster.get("hash"), str) and HASH_RE.match(poster["hash"]):
                out.append({**poster, "kind": "gif" if poster.get("mime") == "image/gif" else "image", "poster": True})
            return
        for item in value.values():
            walk(item, depth + 1)

    walk(payload, 0)
    return out


EX_DROP = {"id", "_ts", "shared", "origin", "from", "custom", "media", "deleted", "hidden"}
KEY_RE = re.compile(r"^[A-Za-z][A-Za-z0-9]{0,23}$")
MEASURE_UNITS = {"cm", "in", "%", "kg", "lb", "none"}


def _clean_exercise(ex: Any) -> dict:
    if not isinstance(ex, dict):
        raise _bad("bad-payload", "an exercise is needed")
    name = clean_text(ex.get("n"), 100)
    if not name:
        raise _bad("bad-payload", "the exercise needs a name")
    out: dict[str, Any] = {"n": name}
    for key, value in ex.items():
        if key == "n" or key in EX_DROP or not KEY_RE.match(key):
            continue
        if isinstance(value, str):
            out[key] = clean_url(value) if key == "url" else clean_text(
                value, 2000 if key in ("desc", "cues") else 120, lines=key in ("desc", "cues"))
        elif isinstance(value, bool):
            out[key] = value
        elif isinstance(value, (int, float)):
            out[key] = value
        elif isinstance(value, list) and len(value) <= 40:
            out[key] = [
                clean_text(x, 120, lines=True) if isinstance(x, str) else x
                for x in value if isinstance(x, str) or isinstance(x, (int, float))
            ]
    if out.get("url") == "":
        out.pop("url", None)
    return out


def _size_of(value: Any) -> int:
    return len(json.dumps(value, separators=(",", ":")))


def clean_payload(item_type: str, payload: Any) -> dict:
    """The cleaned payload of one item, or a LibraryError."""

    if not isinstance(payload, dict):
        raise _bad("bad-payload", "the item needs a payload")
    if item_type == "sound":
        media = clean_ref(payload.get("m"))
        if not media or media["kind"] != "audio":
            raise _bad("bad-payload", "a sound needs its WAV file")
        return {"name": clean_text(payload.get("name"), 40) or "Sound", "m": media}
    if item_type == "exercise":
        out: dict[str, Any] = {"ex": _clean_exercise(payload.get("ex"))}
        if payload.get("media"):
            media = clean_ref(payload.get("media"))
            if not media or media["kind"] == "audio":
                raise _bad("bad-payload", "that is not a picture or a video")
            out["media"] = media
        return out
    if item_type == "plan":
        bundle = clean_json(payload.get("bundle"), depth=10, max_list=500, max_keys=300, max_string=4000)
        if not isinstance(bundle, dict):
            raise _bad("bad-payload", "a plan file is needed")
        if not isinstance(bundle.get("routines"), list) and not isinstance(bundle.get("programmes"), list):
            raise _bad("bad-payload", "that plan has no routines")
        if _size_of(bundle) > 512 * 1024:
            raise _bad("bad-payload", "that plan is too big", 413)
        return {"bundle": bundle}
    if item_type == "equipment":
        profile = clean_json(payload.get("profile"), depth=6, max_list=300, max_keys=60, max_string=120)
        if not isinstance(profile, dict):
            raise _bad("bad-payload", "a gym profile is needed")
        for key in ("id", "_ts", "shared", "origin", "from"):
            profile.pop(key, None)
        if _size_of(profile) > 32 * 1024:
            raise _bad("bad-payload", "that gym profile is too big", 413)
        if refs_of(profile):
            raise _bad("bad-payload", "a gym profile carries no files")
        return {"profile": profile, "name": clean_text(payload.get("name"), 60)}
    if item_type == "tip":
        ex_id = payload.get("exId") if isinstance(payload.get("exId"), str) and ID_RE.match(payload["exId"]) else ""
        text = clean_text(payload.get("text"), TEXT["tip"], lines=True)
        if not ex_id or not text:
            raise _bad("bad-payload", "a tip needs an exercise and some words")
        return {"exId": ex_id, "text": text, "exName": clean_text(payload.get("exName"), 100)}
    if item_type == "look":
        def icon(value: Any) -> dict | None:
            if not isinstance(value, dict):
                return None
            word = value.get("v") if isinstance(value.get("v"), str) else ""
            if not (ICON_RE.match(word) or (len(word) <= 16 and not re.search(r"[\s<>\"'`]", word) and word)):
                return None
            out = {"v": word}
            if HEX_RE.match(value.get("c") or ""):
                out["c"] = value["c"].lower()
            return out

        out = {}
        flame, freeze = icon(payload.get("flame")), icon(payload.get("freeze"))
        if flame:
            out["flame"] = flame
        if freeze:
            out["freeze"] = freeze
        accent = payload.get("accent") or ""
        if HEX_RE.match(accent) or re.match(r"^[a-z]{3,12}$", accent):
            out["accent"] = accent.lower()
        if not out:
            raise _bad("bad-payload", "a look needs an icon or a colour")
        return out
    if item_type == "measures":
        fields = [
            {"name": clean_text((f or {}).get("name"), 40),
             "unit": (f or {}).get("unit") if (f or {}).get("unit") in MEASURE_UNITS else "cm"}
            for f in (payload.get("fields") if isinstance(payload.get("fields"), list) else [])[:20]
        ]
        fields = [f for f in fields if f["name"]]
        if not fields:
            raise _bad("bad-payload", "a set needs at least one field")
        return {"fields": fields}
    if item_type == "avatar":
        media = clean_ref(payload.get("m"))
        if not media or media["kind"] != "image":
            raise _bad("bad-payload", "a profile picture is a still image")
        return {"m": media}
    if item_type in ("photo", "progress", "formvideo"):
        listed = payload.get("media") if isinstance(payload.get("media"), list) else []
        if payload.get("local") is True or any(isinstance(m, dict) and m.get("local") is True for m in listed):
            raise _bad("media-local", "that video stays on the phone that filmed it", 422)
        media = [clean_ref(m) for m in listed]
        media = [m for m in media if m]
        if not media or len(media) > 6:
            raise _bad("bad-payload", "one to six photos or videos")
        if any(m["kind"] == "audio" for m in media):
            raise _bad("bad-payload", "photos and videos only")
        if item_type == "formvideo" and any(m["kind"] != "video" for m in media):
            raise _bad("bad-payload", "form checks are videos")
        out = {"media": media, "caption": clean_text(payload.get("caption"), 200)}
        ex_id = payload.get("exId") if isinstance(payload.get("exId"), str) and ID_RE.match(payload["exId"]) else ""
        if ex_id:
            out["exId"] = ex_id
        return out
    raise _bad("type-off", "that kind of item is not shared on this server")


def search_text_of(item: SharedItem) -> str:
    """The words a search looks through, beside title and description."""

    payload = item.payload or {}
    parts: list[Any] = [item.title, item.desc]
    if item.type == "exercise":
        ex = payload.get("ex") or {}
        parts += [ex.get("n"), ex.get("eq"), ex.get("bp"), ex.get("tg")]
    if item.type == "sound":
        parts.append(payload.get("name"))
    if item.type == "tip":
        parts += [payload.get("exName"), payload.get("text")]
    if item.type == "equipment":
        parts.append(payload.get("name"))
    if item.type == "plan":
        for routine in ((payload.get("bundle") or {}).get("routines") or [])[:30]:
            parts.append((routine or {}).get("name"))
    return " ".join(p for p in parts if isinstance(p, str)).lower()


# --- helpers ---------------------------------------------------------------------------------


def _ms(moment: datetime | None) -> int:
    if moment is None:
        return 0
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return int(moment.timestamp() * 1000)


def _fail(status: int, error: str, code: str | None = None, **extra: Any) -> JSONResponse:
    body: dict[str, Any] = {"error": error}
    if code:
        body["code"] = code
    body.update(extra)
    return JSONResponse(status_code=status, content=body)


def _settings():
    return get_settings()


def library_on() -> bool:
    return bool(_settings().library)


def allowed_types() -> list[str]:
    """Which kinds this server takes: the personal ones only when it was asked for them."""

    settings = _settings()
    allowed = ALL_TYPES if settings.share_personal_media else BASE_TYPES
    listed = [s.strip() for s in (settings.share_types or "").split(",") if s.strip()]
    types = [t for t in allowed if t in listed] if listed else list(allowed)
    if settings.share_personal_media and listed and not any(t in listed for t in PERSONAL_TYPES):
        types = types + PERSONAL_TYPES
    return types


def _caps() -> dict[str, float]:
    settings = _settings()
    return {
        "quotaMB": settings.share_quota_mb, "videoMB": settings.share_video_mb,
        "imageMB": settings.share_image_mb, "gifMB": settings.share_gif_mb,
        "soundMB": settings.share_sound_mb, "soundSec": settings.share_sound_sec,
        "avatarKB": settings.share_avatar_kb, "title": TEXT["title"], "desc": TEXT["desc"],
    }


def public_library_config() -> dict[str, Any]:
    """The block ``/api/config`` hands a session when the library is on."""

    consent = current_consent("library")
    return {
        "types": allowed_types(),
        "review": bool(_settings().share_review),
        "personalMedia": bool(_settings().share_personal_media),
        "limits": _caps(),
        "consent": {"kind": consent["kind"], "v": consent["v"], "hash": consent["hash"]},
    }


def _blocked(db: DbSession, digest: str) -> bool:
    return db.get(BlockedMedia, digest) is not None


def _banned(db: DbSession, user: User) -> bool:
    ban = db.get(ShareBan, user.id)
    return bool(ban and ban.banned)


def _uploads(user_id: uuid.UUID) -> Path:
    return Path(_settings().data_dir) / "uploads" / str(user_id)


def _start_status(item_type: str) -> str:
    if item_type in PERSONAL_TYPES or _settings().share_review:
        return "pending"
    return "live"


def _can_read(user: User, item: SharedItem) -> bool:
    if item.owner_id == user.id or user.is_admin:
        return True
    return item.status == "live"


def _avatar_of(db: DbSession, owner_id: uuid.UUID) -> str | None:
    row = db.scalars(
        select(SharedItem).where(
            SharedItem.owner_id == owner_id,
            SharedItem.type == "avatar",
            SharedItem.status == "live",
        )
    ).first()
    media = (row.media or []) if row else []
    return media[0] if media else None


def _plan_summary(payload: dict) -> dict[str, Any]:
    bundle = (payload or {}).get("bundle") or {}
    routines = (bundle.get("routines") if isinstance(bundle.get("routines"), list) else [])[:20]
    ex_ids: list[str] = []
    for routine in bundle.get("routines") if isinstance(bundle.get("routines"), list) else []:
        for entry in (routine or {}).get("ex") or []:
            if isinstance(entry, dict) and isinstance(entry.get("id"), str) and entry["id"] not in ex_ids and len(ex_ids) < 80:
                ex_ids.append(entry["id"])
    return {
        "routines": [{"name": str((r or {}).get("name") or "")[:60],
                      "n": len((r or {}).get("ex") or [])} for r in routines],
        "programmes": len(bundle.get("programmes")) if isinstance(bundle.get("programmes"), list) else 0,
        "days": len(bundle.get("week")) if isinstance(bundle.get("week"), dict) else 0,
        "exIds": ex_ids,
        "customEx": len(bundle.get("customEx")) if isinstance(bundle.get("customEx"), list) else 0,
    }


def _for_client(db: DbSession, item: SharedItem, viewer: User, *, full: bool = False) -> dict[str, Any]:
    """The item as openGym's client reads it: attribution read fresh, payload only when allowed."""

    owner = db.get(User, item.owner_id)
    mine = item.owner_id == viewer.id
    out: dict[str, Any] = {
        "id": item.id, "type": item.type, "gymId": item.gym_id, "title": item.title,
        "desc": item.desc, "lang": item.lang,
        "media": [] if item.status == "removed" else list(item.media or []),
        "version": item.version, "rev": item.rev, "status": item.status,
        "createdAt": _ms(item.created_at), "updatedAt": _ms(item.updated_at),
        "consentId": (item.consent or {}).get("id"),
        "stats": {"imports": item.imports or 0},
        "by": {"id": str(item.owner_id), "name": owner.username if owner else "",
               "avatar": _avatar_of(db, item.owner_id) if owner else None},
        "at": _ms(item.created_at),
    }
    if mine:
        out["mine"] = True
        if item.src:
            out["src"] = item.src
        if item.mod and item.status in ("hidden", "removed", "pending"):
            out["mod"] = {"action": item.mod.get("action"), "at": item.mod.get("at")}
    if item.status == "removed":
        return out
    if full or item.type != "plan":
        out["payload"] = item.payload
    else:
        out["summary"] = _plan_summary(item.payload)
    return out


def _check_media(db: DbSession, user: User, item_type: str, payload: dict) -> list[dict]:
    """Every file the payload names, checked against what is really on disk for this person."""

    caps = _caps()
    files: list[dict] = []
    missing: list[str] = []
    for ref in ref_objects(payload):
        digest = ref["hash"]
        if _blocked(db, digest):
            raise LibraryError(422, "media-blocked", "that file cannot be shared on this server")
        path = find_file(user.id, digest)
        if path is None:
            if digest not in missing:
                missing.append(digest)
            continue
        ext = path.suffix.lstrip(".").lower()
        mime = EXT_MIME.get(ext)
        kind = KIND_OF.get(mime or "")
        same_family = ref.get("mime") == mime or (
            KIND_OF.get(ref.get("mime")) == "video" and kind == "video" and mime != "video/webm")
        if not same_family:
            raise LibraryError(422, "media-type", "that file is not what the item says it is")
        if not ref.get("poster") and kind not in KINDS_FOR.get(item_type, ["image", "gif", "video"]):
            raise LibraryError(422, "media-type", "that kind of file does not go with this item")
        cap_mb = (caps["avatarKB"] / 1024 if item_type == "avatar"
                  else caps["videoMB"] if kind == "video"
                  else caps["gifMB"] if kind == "gif"
                  else caps["soundMB"] if kind == "audio"
                  else caps["imageMB"])
        size = path.stat().st_size
        if size > cap_mb * MB:
            raise LibraryError(413, "media-too-large", "that file is too big to share", {"maxMB": cap_mb})
        # The second look at what the container still says about who, where and when.
        from app.modules.opengym_compat.library_media import check_shareable

        check_shareable(path, mime, size, {"soundSec": caps["soundSec"]})
        files.append({"hash": digest, "path": path, "ext": ext, "size": size})
    if missing:
        raise LibraryError(409, "media-missing", "upload these files first", {"missing": missing})
    return files


def _bytes_of(db: DbSession, user_id: uuid.UUID, except_id: str | None = None) -> int:
    total = 0
    seen: set[str] = set()
    for item in db.scalars(select(SharedItem).where(SharedItem.owner_id == user_id)):
        if item.id == except_id or item.status in ("removed", "withdrawn"):
            continue
        for digest in item.media or []:
            if digest in seen:
                continue
            seen.add(digest)
            path = find_file(user_id, digest)
            if path is not None:
                total += path.stat().st_size
    return total


def _quota_ok(db: DbSession, user: User, files: list[dict], except_id: str | None = None) -> bool:
    quota_mb = _settings().share_quota_mb
    if not quota_mb:
        return True
    have = set()
    for item in db.scalars(select(SharedItem).where(SharedItem.owner_id == user.id)):
        if item.id == except_id or item.status in ("removed", "withdrawn"):
            continue
        have.update(item.media or [])
    extra = sum(f["size"] for f in files if f["hash"] not in have)
    return _bytes_of(db, user.id, except_id) + extra <= quota_mb * MB


def _auto_hide(item: SharedItem, reports: list[dict]) -> bool:
    """After a report: does the item step out of sight until an admin looks?"""

    if item.status != "live":
        return False
    since = (item.mod or {}).get("at", 0) if (item.mod or {}).get("action") in ("approve", "restore", "unban") else 0
    fresh = [r for r in reports if r.get("at", 0) > since]
    people = len({r.get("by") for r in fresh})
    if people >= _settings().share_autohide_reports or any(r.get("reason") == "licensed" for r in fresh):
        item.status = "pending"
        item.mod = {
            "by": None, "at": int(utcnow().timestamp() * 1000), "action": "auto-hide",
            "reason": "licensed" if any(r.get("reason") == "licensed" for r in fresh) else "reports",
        }
        return True
    return False


def _consent_record(user: User, item_id: str | None, lang: Any) -> dict[str, Any]:
    """The record openGym keeps for a consent: which version and hash was agreed to, and when."""

    current = current_consent("library")
    return {
        "id": "c_" + uuid.uuid4().hex[:16], "kind": "library",
        "memberId": str(user.id), "subjectId": item_id,
        "v": current["v"], "hash": current["hash"], "lang": language_of(lang),
        "at": int(utcnow().timestamp() * 1000), "revokedAt": None,
    }


def _new_id() -> str:
    return "si_" + uuid.uuid4().hex[:16]


async def _body(request: Request) -> dict:
    try:
        body = await request.json()
    except Exception:
        return {}
    return body if isinstance(body, dict) else {}


# openGym's per-profile budgets (api/budgets.js), same names and numbers. A window per budget per
# profile, in this process, as openGym's are: one worker behind one address never shares a budget
# with another profile.
BUDGETS: dict[str, tuple[int, int]] = {
    "library.list": (600, 3600),
    "library.publish": (20, 3600),
    "library.edit": (60, 3600),
    "library.report": (10, 3600),
    "library.import": (120, 3600),
    "admin.gyms": (300, 3600),
}
_WINDOWS: dict[tuple[str, str], list[float]] = {}


def _take(budget: str, key: Any) -> int:
    """0 when the caller is within budget, else the seconds to wait (openGym's window)."""

    limit, window = BUDGETS[budget]
    now = time.monotonic()
    state = _WINDOWS.setdefault((budget, str(key)), [now, 0.0])
    if now - state[0] >= window:
        state[0], state[1] = now, 0.0
    if state[1] >= limit:
        return int(window - (now - state[0])) + 1
    state[1] += 1
    return 0


def _guard(request: Request, db: DbSession, budget: str = "library.list") -> tuple[User | None, JSONResponse | None]:
    """The library's front door: on, signed in, and within this route's budget."""

    if not library_on():
        return None, _fail(404, "the community library is off on this server", "sharing-off")
    user = _who(request, db)
    if user is None:
        return None, _fail(401, "not signed in")
    wait = _take(budget, user.id)
    if wait:
        return None, JSONResponse(
            status_code=429,
            content={"error": "slow down a little", "code": "rate-limited", "retryAfter": wait},
            headers={"Retry-After": str(wait)},
        )
    return user, None


# --- routes ----------------------------------------------------------------------------------


@router.get("/api/shared")
def list_shared(
    request: Request,
    db: Db,
    type: str = Query(""),  # noqa: A002 - openGym's own parameter name
    q: str = Query(""),
    lang: str = Query(""),
    sort: str = Query("new"),
    mine: str = Query(""),
    gym: str = Query(""),
    ex: str = Query(""),
    cursor: str = Query("0"),
):
    """Browse what this server shares: live items, plus one's own in any state."""

    user, refused = _guard(request, db, "library.list")
    if refused:
        return refused
    words = [w for w in clean_text(q, 80).lower().split(" ") if w]
    langs = [s.strip() for s in lang.split(",") if LANG_RE.match(s.strip())]
    try:
        start = max(0, int(cursor or 0))
    except ValueError:
        start = 0
    types = allowed_types()
    rows: list[SharedItem] = []
    for item in db.scalars(select(SharedItem)):
        if type and item.type != type:
            continue
        if ex and (item.type != "tip" or (item.payload or {}).get("exId") != ex):
            continue
        if item.type not in types and item.owner_id != user.id:
            continue
        if mine == "1":
            if item.owner_id != user.id:
                continue
        elif item.status != "live" and item.owner_id != user.id:
            continue
        if item.status == "removed" and item.owner_id != user.id:
            continue
        if gym and (item.gym_id or "") != ("" if gym == "server" else gym):
            continue
        if langs and item.owner_id != user.id and not any(
                (item.lang or "en").split("-")[0] == l.split("-")[0] for l in langs):
            continue
        if not _can_read(user, item):
            continue
        if words:
            hay = search_text_of(item)
            if not all(w in hay for w in words):
                continue
        rows.append(item)
    if sort == "popular":
        rows.sort(key=lambda i: (-(i.imports or 0), -_ms(i.created_at)))
    else:
        rows.sort(key=lambda i: -_ms(i.updated_at or i.created_at))
    page = rows[start:start + PAGE]
    return {
        "items": [_for_client(db, item, user) for item in page],
        "next": str(start + PAGE) if start + PAGE < len(rows) else None,
        "total": len(rows),
    }


@router.get("/api/shared/media/{digest}")
def shared_media(digest: str, request: Request, db: Db):
    """The bytes of a file a visible item names: the preview before an import."""

    user, refused = _guard(request, db)
    if refused:
        return refused
    if not HASH_RE.match(digest or "") or _blocked(db, digest):
        return _fail(404, "no such file", "media-missing")
    seen = None
    for item in db.scalars(select(SharedItem).where(SharedItem.status != "removed")):
        if digest in (item.media or []) and _can_read(user, item):
            if item.status == "live" or item.owner_id == user.id or user.is_admin:
                seen = item
                break
    if seen is None:
        return _fail(404, "no such file", "media-missing")
    path = find_file(seen.owner_id, digest)
    if path is None:
        return _fail(404, "no such file", "media-missing")
    return FileResponse(path, media_type=EXT_MIME.get(path.suffix.lstrip(".").lower(), "application/octet-stream"))


@router.get("/api/shared/{item_id}")
def get_shared(item_id: str, request: Request, db: Db):
    """One item, in full: the plan summary is for the list, not for the sheet."""

    user, refused = _guard(request, db)
    if refused:
        return refused
    item = db.get(SharedItem, item_id)
    if item is None or not _can_read(user, item):
        return _fail(404, "no such item", "not-found")
    return {"item": _for_client(db, item, user, full=True)}


@router.post("/api/shared")
async def publish(request: Request, db: Db):
    """Share one of your own things, after the per-item consent."""

    user, refused = _guard(request, db, "library.publish")
    if refused:
        return refused
    if _banned(db, user):
        return _fail(403, "sharing is paused for your account on this server", "banned")
    body = await _body(request)
    gym_id = body.get("gymId") if isinstance(body.get("gymId"), str) and body.get("gymId") else None
    if gym_id:
        return _fail(501, "gyms are not built in this build", "gyms-not-built")
    item_type = str(body.get("type") or "")
    if item_type not in allowed_types():
        return _fail(400, "that kind of item is not shared on this server", "type-off")
    consent = body.get("consent")
    if not isinstance(consent, dict) or consent.get("own") is not True:
        return _fail(400, "tick that it is yours to share", "consent-own")
    if not consent_current("library", consent):
        return _fail(409, "the consent text changed, please read it again", "consent-outdated",
                     consent=current_consent("library"))
    try:
        payload = clean_payload(item_type, body.get("payload"))
        files = _check_media(db, user, item_type, payload)
    except LibraryError as error:
        return _fail(error.status, error.message, error.code, **error.extra)
    mine = [i for i in db.scalars(select(SharedItem).where(SharedItem.owner_id == user.id))
            if i.type == item_type and i.status in ("live", "pending", "hidden")]
    if item_type != "avatar" and len(mine) >= _settings().share_items_per_type:
        return _fail(409, "you shared the most this server takes of these", "too-many",
                     max=_settings().share_items_per_type)
    if not _quota_ok(db, user, files):
        return _fail(413, "your space for shared things is full", "quota",
                     quotaMB=_settings().share_quota_mb)
    now = utcnow()
    item = SharedItem(
        id=_new_id(), owner_id=user.id, type=item_type, gym_id=gym_id,
        src=body.get("src") if isinstance(body.get("src"), str) and re.match(r"^[A-Za-z0-9_.:-]{1,80}$", body["src"]) else None,
        title=(clean_text(body.get("title"), TEXT["title"])
               or clean_text((payload.get("name") or (payload.get("ex") or {}).get("n")
                              or payload.get("exName") or ""), TEXT["title"])
               or "Untitled"),
        desc=clean_text(body.get("desc"), TEXT["desc"], lines=True),
        lang=clean_lang(body.get("lang")),
        payload=payload, media=refs_of(payload), version=1, rev=1,
        status=_start_status(item_type), imports=0, importers=[], copies={}, reports=[],
        consent=_consent_record(user, None, body.get("lang")),
        mod=None,
    )
    if item_type == "avatar":
        for other in db.scalars(select(SharedItem).where(
                SharedItem.owner_id == user.id, SharedItem.type == "avatar")):
            if other.status not in ("removed", "withdrawn"):
                other.status = "withdrawn"
    db.add(item)
    db.commit()
    return JSONResponse(status_code=201, content={
        "id": item.id, "status": item.status, "item": _for_client(db, item, user, full=True)})


@router.patch("/api/shared/{item_id}")
async def edit_shared(item_id: str, request: Request, db: Db):
    """A new title, description or version. If-Match (or ``rev`` in the body) is what the editor saw."""

    user, refused = _guard(request, db, "library.edit")
    if refused:
        return refused
    if _banned(db, user):
        return _fail(403, "sharing is paused for your account on this server", "banned")
    body = await _body(request)
    item = db.get(SharedItem, item_id)
    if item is None or item.owner_id != user.id:
        return _fail(404, "no such item", "not-found")
    if item.status == "withdrawn":
        return _fail(409, "that is not shared any more", "withdrawn")
    header = request.headers.get("if-match")
    try:
        want = int(header) if header is not None else int(body.get("rev"))
    except (TypeError, ValueError):
        want = -1
    if want != item.rev:
        return _fail(412, "someone changed it in the meantime", "rev-mismatch", rev=item.rev)
    payload = None
    if "payload" in body:
        try:
            payload = clean_payload(item.type, body.get("payload"))
            files = _check_media(db, user, item.type, payload)
        except LibraryError as error:
            return _fail(error.status, error.message, error.code, **error.extra)
        if not _quota_ok(db, user, files, item.id):
            return _fail(413, "your space for shared things is full", "quota",
                         quotaMB=_settings().share_quota_mb)
    if isinstance(body.get("title"), str):
        item.title = clean_text(body["title"], TEXT["title"]) or item.title
    if isinstance(body.get("desc"), str):
        item.desc = clean_text(body["desc"], TEXT["desc"], lines=True)
    if isinstance(body.get("lang"), str):
        item.lang = clean_lang(body["lang"])
    if payload is not None:
        item.payload = payload
        item.media = refs_of(payload)
        item.version += 1
        if item.status == "live" and _start_status(item.type) == "pending":
            item.status = "pending"
    item.rev += 1
    item.updated_at = utcnow()
    db.commit()
    return {"rev": item.rev, "version": item.version, "status": item.status,
            "item": _for_client(db, item, user, full=True)}


@router.delete("/api/shared/{item_id}")
async def withdraw(item_id: str, request: Request, db: Db):
    """Stop sharing. Copies people took stay theirs."""

    user, refused = _guard(request, db, "library.edit")
    if refused:
        return refused
    item = db.get(SharedItem, item_id)
    if item is None or item.owner_id != user.id:
        return _fail(404, "no such item", "not-found")
    if item.status != "withdrawn":
        item.status = "withdrawn"
        item.rev += 1
        item.updated_at = utcnow()
        db.commit()
    return {"status": "withdrawn"}


@router.post("/api/shared/{item_id}/import")
async def import_shared(item_id: str, request: Request, db: Db):
    """Copy an item into your own profile: its payload, and its files into your own folder."""

    user, refused = _guard(request, db, "library.import")
    if refused:
        return refused
    if _banned(db, user):
        return _fail(403, "sharing is paused for your account on this server", "banned")
    item = db.get(SharedItem, item_id)
    if item is None or not _can_read(user, item) or item.status in ("removed", "withdrawn"):
        return _fail(404, "no such item", "not-found")
    if item.type == "avatar" or item.type in PERSONAL_TYPES:
        return _fail(403, "this one is only to look at", "not-importable")
    folder = _uploads(user.id)
    folder.mkdir(parents=True, exist_ok=True)
    copied: list[str] = []
    made: list[str] = []
    for digest in item.media or []:
        if _blocked(db, digest):
            continue
        source = find_file(item.owner_id, digest)
        if source is None:
            continue
        target = folder / source.name
        if not target.exists():
            shutil.copyfile(source, target)
            made.append(digest)
        copied.append(digest)
    first = str(user.id) not in (item.importers or [])
    mine_copies = (item.copies or {}).get(str(user.id)) or []
    if item.owner_id != user.id and (first or any(h not in mine_copies for h in made)):
        if first:
            item.importers = list(item.importers or []) + [str(user.id)]
            item.imports = (item.imports or 0) + 1
        item.copies = {**(item.copies or {}), str(user.id): sorted(set(mine_copies) | set(made))}
        db.commit()
    owner = db.get(User, item.owner_id)
    return {
        "payload": item.payload, "media": copied, "type": item.type, "title": item.title,
        "origin": {
            "kind": "library", "id": item.id, "version": item.version,
            "by": owner.username if owner else "", "server": str(request.base_url).rstrip("/"),
        },
        "item": _for_client(db, item, user, full=True),
    }


@router.post("/api/shared/{item_id}/report")
async def report_shared(item_id: str, request: Request, db: Db):
    """Report what does not belong. Enough reports, or one licensing claim, hide it until an admin looks."""

    user, refused = _guard(request, db, "library.report")
    if refused:
        return refused
    if _banned(db, user):
        return _fail(403, "sharing is paused for your account on this server", "banned")
    body = await _body(request)
    item = db.get(SharedItem, item_id)
    if item is None or not _can_read(user, item):
        return _fail(404, "no such item", "not-found")
    if item.owner_id == user.id:
        return _fail(403, "that one is yours", "own-item")
    if item.status in ("removed", "withdrawn"):
        return _fail(404, "no such item", "not-found")
    reason = body.get("reason") if body.get("reason") in REPORT_REASONS else None
    if not reason:
        return _fail(400, "pick a reason", "bad-reason", reasons=REPORT_REASONS)
    if any(r.get("by") == str(user.id) for r in item.reports or []):
        return _fail(409, "you reported this already", "already-reported")
    note = clean_text(body.get("note"), TEXT["note"], lines=True)
    reports = list(item.reports or []) + [{
        "by": str(user.id), "reason": reason, "note": note,
        "at": int(utcnow().timestamp() * 1000)}]
    item.reports = reports
    _auto_hide(item, reports)
    db.commit()
    return {"ok": True, "status": item.status}


# --- moderation (library/moderation.js) ------------------------------------------------------

MOD_ACTIONS = ["approve", "hide", "restore", "remove"]


def _admin_guard(request: Request, db: DbSession) -> tuple[User | None, JSONResponse | None]:
    user, refused = _guard(request, db, "admin.gyms")
    if refused:
        return None, refused
    if not user.is_admin:
        return None, _fail(403, "admins only", "not-admin")
    return user, None


def _mod_view(db: DbSession, item: SharedItem, viewer: User) -> dict[str, Any]:
    owner = db.get(User, item.owner_id)
    out = _for_client(db, item, viewer, full=True)
    out["owner"] = {"id": str(item.owner_id), "name": owner.username if owner else "",
                    "banned": _banned(db, owner) if owner else False}
    out["reports"] = list(item.reports or [])
    out["mod"] = item.mod
    out["imports"] = item.imports or 0
    # The admin screen shows how many people took a copy, and warns with that number before a
    # removal, so it needs the count rather than the list.
    out["importers"] = len(item.importers or [])
    return out


@router.get("/api/admin/shared")
def admin_list_shared(request: Request, db: Db, status: str = Query(""), reported: str = Query(""),
                      type: str = Query(""),  # noqa: A002 - openGym's own parameter name
                      owner: str = Query(""), q: str = Query("")):
    """Everything shared, whatever its state, for the admin screen and its three tabs.

    The shape is openGym's own (``moderation.js``): the rows, the counts each tab shows, and
    whether this server reviews before listing. Most-reported first, as its screen expects.
    """

    user, refused = _admin_guard(request, db)
    if refused:
        return refused
    words = [w for w in clean_text(q, 80).lower().split(" ") if w]
    every = list(db.scalars(select(SharedItem)))
    mine = [item for item in every if user.is_admin or item.owner_id == user.id]
    rows = [
        item for item in mine
        if (not status or item.status == status)
        and (reported != "1" or bool(item.reports or []))
        and (not type or item.type == type)
        and (not owner or str(item.owner_id) == owner)
        and (not words or all(w in search_text_of(item) for w in words))
    ]
    rows.sort(key=lambda i: (-len(i.reports or []), -_ms(i.updated_at or i.created_at)))
    return {
        "items": [_mod_view(db, item, user) for item in rows[:200]],
        "counts": {
            "reported": len([i for i in mine if i.status != "removed" and any(
                not i.mod or (r or {}).get("at", 0) > i.mod.get("at", 0) for r in i.reports or [])]),
            "pending": len([i for i in mine if i.status == "pending"]),
            "all": len(mine),
        },
        "review": bool(_settings().share_review),
    }


@router.post("/api/admin/shared/{item_id}")
async def admin_act_on_shared(item_id: str, request: Request, db: Db):
    """approve, hide, restore or remove. Every action needs a short reason and is recorded."""

    user, refused = _admin_guard(request, db)
    if refused:
        return refused
    body = await _body(request)
    action = body.get("action")
    if action not in MOD_ACTIONS:
        return _fail(400, "pick an action", "bad-action", actions=MOD_ACTIONS)
    reason = clean_text(body.get("reason"), 300, lines=True)
    if len(reason) < 3:
        return _fail(400, "say why, in a few words", "reason-required")
    item = db.get(SharedItem, item_id)
    if item is None:
        return _fail(404, "no such item", "not-found")
    if item.status == "removed":
        return _fail(409, "that one is gone already", "removed")
    if item.status == "withdrawn" and action != "remove":
        return _fail(409, "the owner stopped sharing it", "withdrawn")
    now = int(utcnow().timestamp() * 1000)
    copies_removed = 0
    if action == "remove":
        # The files this item's own import put in other people's folders, and only those: a file
        # they had already, or one another of their items still names, stays.
        for importer, hashes in (item.copies or {}).items():
            try:
                importer_id = uuid.UUID(str(importer))
            except (TypeError, ValueError):
                continue
            held: set[str] = set()
            for other in db.scalars(select(SharedItem).where(SharedItem.owner_id == importer_id)):
                if other.id != item.id and other.status not in ("removed", "withdrawn"):
                    held.update(other.media or [])
            for digest in hashes or []:
                if digest in held:
                    continue
                path = find_file(importer_id, digest)
                if path is not None:
                    path.unlink(missing_ok=True)
                    copies_removed += 1
    if action == "approve":
        item.status = "live"
    elif action == "hide":
        item.status = "hidden"
    elif action == "restore":
        item.status = "live"
        item.reports = []
    else:  # remove
        item.status = "removed"
        for digest in item.media or []:
            if db.get(BlockedMedia, digest) is None:
                db.add(BlockedMedia(hash=digest))
    item.mod = {"by": str(user.id), "at": now, "action": action, "reason": reason}
    item.updated_at = utcnow()
    db.commit()
    return {"status": item.status, **({"copiesRemoved": copies_removed} if action == "remove" else {}),
            "item": _mod_view(db, item, user)}


@router.post("/api/admin/users/{user_id}/sharing")
async def admin_set_sharing(user_id: str, request: Request, db: Db):
    """Pause or restore one person's sharing. Pausing hides what they shared until it is restored."""

    user, refused = _admin_guard(request, db)
    if refused:
        return refused
    body = await _body(request)
    banned = body.get("banned")
    if not isinstance(banned, bool):
        return _fail(400, "say whether sharing is paused", "bad-request")
    reason = clean_text(body.get("reason"), 300, lines=True)
    if len(reason) < 3:
        return _fail(400, "say why, in a few words", "reason-required")
    try:
        target = db.get(User, uuid.UUID(str(user_id)))
    except ValueError:
        target = None
    if target is None:
        return _fail(404, "no such person", "not-found")
    ban = db.get(ShareBan, target.id)
    if ban is None:
        ban = ShareBan(user_id=target.id, banned=banned, reason=reason, by_id=user.id, at=utcnow())
        db.add(ban)
    else:
        ban.banned, ban.reason, ban.by_id, ban.at = banned, reason, user.id, utcnow()
    if banned:
        for item in db.scalars(select(SharedItem).where(SharedItem.owner_id == target.id)):
            if item.status == "live":
                item.status = "hidden"
                item.mod = {"by": str(user.id), "at": int(utcnow().timestamp() * 1000),
                            "action": "hide", "reason": "sharing paused"}
    db.commit()
    return {"ok": True, "banned": banned}


def remove_user(db: DbSession, user_id: uuid.UUID) -> None:
    """Account deleted: what they shared stops being shared, and they leave every list.

    openGym's own sweep (``removeUser``): the item keeps its id and its file hashes - they say
    nothing about anyone, and an admin can still remove a reported item - but its words go now,
    not after the withdraw grace (that is for someone who may share it again, and they will not).
    Copies other people took stay theirs. Their own upload folder goes with the account.
    """

    for item in db.scalars(select(SharedItem).where(SharedItem.owner_id == user_id)):
        if item.status not in ("removed", "withdrawn"):
            item.status = "withdrawn"
        item.payload, item.title, item.desc, item.src = {}, "", "", None
        item.updated_at = utcnow()
    for item in db.scalars(select(SharedItem)):
        if str(user_id) in (item.importers or []):
            item.importers = [x for x in item.importers if x != str(user_id)]
        if (item.copies or {}).get(str(user_id)) is not None:
            item.copies = {k: v for k, v in (item.copies or {}).items() if k != str(user_id)}
        if any((r or {}).get("by") == str(user_id) for r in item.reports or []):
            item.reports = [({**r, "by": None} if (r or {}).get("by") == str(user_id) else r)
                            for r in item.reports or []]
    ban = db.get(ShareBan, user_id)
    if ban is not None:
        db.delete(ban)
