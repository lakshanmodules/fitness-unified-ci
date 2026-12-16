"""openGym's ``/api/integrations``: the Settings -> Integrations page's nine routes.

openGym's hub (``api/integrations/``, ~1,600 lines) is a real machine: provider objects, sealed
secrets per connection, a delivery outbox with retries and a per-connection log, and a Strava
OAuth dance. None of that exists in this build, and half of it - a connect that stores a
connection nothing ever delivers to - would be scaffolding that looks like a feature. So this
module answers exactly as openGym's own server answers when no provider is switched on, which
is its default state:

* ``GET  /api/integrations``            ``{providers: [], connections: []}``
* every other route                    404 ``{code: "off"}``
* ``GET  /api/integrations/oauth/...`` a redirect back to Settings -> Integrations with
                                        ``error=off``, which is what its page reads

That keeps the screen honest ("nothing to connect here") instead of leaving a 404 in the console,
and it is the same answer an instance with ``INTEGRATIONS`` unset gives. The hub itself is its own
piece of work, named in the parity list rather than pretended here.
"""

from __future__ import annotations

from typing import Annotated
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy.orm import Session as DbSession

from app.core.db import get_db
from app.modules.opengym_compat.misc import _who

router = APIRouter(tags=["opengym-integrations"])
Db = Annotated[DbSession, Depends(get_db)]

BACK = "/#/settings/integrations"


def _off() -> JSONResponse:
    return JSONResponse(
        status_code=404,
        content={"error": "integrations are off on this server", "code": "off"},
    )


def _back(provider: str) -> RedirectResponse:
    """The page the OAuth routes come back to, saying how it went (openGym's own redirect)."""

    query = urlencode({"intg": provider[:40], "error": "off"})
    return RedirectResponse(f"{BACK}?{query}", status_code=302,
                            headers={"Cache-Control": "no-store"})


@router.get("/api/integrations")
def list_integrations(request: Request, db: Db):
    """What this server offers and what the caller has connected: nothing, and nothing."""

    if _who(request, db) is None:
        return JSONResponse(status_code=401, content={"error": "not signed in"})
    return {"providers": [], "connections": []}


@router.get("/api/integrations/oauth/start")
def oauth_start(request: Request, db: Db, provider: str = ""):
    """A provider's sign-in begins here. No provider is configured, so it says so on the way back."""

    return _back(provider or "oauth")


@router.get("/api/integrations/oauth/callback")
def oauth_callback(request: Request, db: Db):
    """The provider sends the person back here. Nothing to finish, so the page is told."""

    return _back("strava")


@router.post("/api/integrations/connect")
def connect(request: Request, db: Db):
    if _who(request, db) is None:
        return JSONResponse(status_code=401, content={"error": "not signed in"})
    return _off()


@router.post("/api/integrations/update")
def update(request: Request, db: Db):
    if _who(request, db) is None:
        return JSONResponse(status_code=401, content={"error": "not signed in"})
    return _off()


@router.post("/api/integrations/disconnect")
def disconnect(request: Request, db: Db):
    if _who(request, db) is None:
        return JSONResponse(status_code=401, content={"error": "not signed in"})
    return _off()


@router.post("/api/integrations/test")
def test(request: Request, db: Db):
    if _who(request, db) is None:
        return JSONResponse(status_code=401, content={"error": "not signed in"})
    return _off()


@router.post("/api/integrations/retry")
def retry(request: Request, db: Db):
    if _who(request, db) is None:
        return JSONResponse(status_code=401, content={"error": "not signed in"})
    return _off()


@router.get("/api/integrations/log")
def log(request: Request, db: Db):
    if _who(request, db) is None:
        return JSONResponse(status_code=401, content={"error": "not signed in"})
    return _off()
