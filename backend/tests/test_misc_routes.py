"""Phase 1 of the parity programme: the openGym routes a screen called and got a 404 for.

Each test drives the route the way the vendored screen does, and checks the answer the screen can
actually use - including, for the features that are deliberately absent here, the code it reads to
say "not on this server" instead of showing a broken screen.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_engine
from app.modules.auth.models import Session as AuthSession
from app.modules.opengym_compat.routes import OpenGymState
from app.modules.users.models import User
from tests.conftest import register, web_login


def signed_in(client, username: str = "lakshan") -> dict:
    register(client, username=username)
    return {"Authorization": f"Bearer {web_login(client, username=username)}"}


def seed(username: str, state: dict) -> None:
    with Session(get_engine()) as db:
        user = db.scalar(select(User).where(User.username == username))
        assert user is not None
        db.merge(OpenGymState(user_id=user.id, rev=7, state=state))
        db.commit()


# ---------------------------------------------------------------- /api/nudge-check

def test_a_trained_day_is_not_nudged(client):
    headers = signed_in(client)
    seed("lakshan", {"workouts": [{"d": "2026-12-14", "name": "Upper"}], "week": {"1": ["r1"]}})
    body = client.get("/api/nudge-check?date=2026-12-14", headers=headers).json()
    assert body == {"date": "2026-12-14", "done": True, "nudge": False, "rev": 7}


def test_a_planned_day_with_nothing_logged_is_nudged(client):
    headers = signed_in(client)
    seed("lakshan", {"workouts": [], "week": {"1": ["r1"]}})  # 2026-12-14 is a Monday
    body = client.get("/api/nudge-check?date=2026-12-14", headers=headers).json()
    assert body["done"] is False
    assert body["nudge"] is True


def test_an_excused_day_is_never_nudged(client):
    headers = signed_in(client)
    seed("lakshan", {"workouts": [], "week": {"1": ["r1"]}, "dayNotes": {"2026-12-14": {"tag": "sick"}}})
    body = client.get("/api/nudge-check?date=2026-12-14", headers=headers).json()
    assert body["done"] is True
    assert body["nudge"] is False


def test_a_day_the_plan_does_not_ask_for_is_not_nudged(client):
    headers = signed_in(client)
    seed("lakshan", {"workouts": [], "week": {"1": ["r1"]}})
    body = client.get("/api/nudge-check?date=2026-12-16", headers=headers).json()  # a Wednesday
    assert body["nudge"] is False


def test_a_bad_date_is_refused_and_a_stranger_is_not_answered(client):
    headers = signed_in(client)
    bad = client.get("/api/nudge-check?date=14-12-2026", headers=headers)
    assert bad.status_code == 400
    assert bad.json()["code"] == "date-invalid"
    assert client.get("/api/nudge-check?date=2026-12-14").status_code == 401


# ---------------------------------------------------------------- /api/logout/all

def test_signing_out_everywhere_ends_every_session(client):
    headers = signed_in(client)
    with Session(get_engine()) as db:
        user = db.scalar(select(User).where(User.username == "lakshan"))
        assert user is not None
        db.add(AuthSession(user_id=user.id, client_type="web", state="active"))
        db.commit()
        before = db.scalars(select(AuthSession).where(AuthSession.user_id == user.id)).all()
        assert len(before) >= 2
    answer = client.post("/api/logout/all", headers=headers)
    assert answer.status_code == 200, answer.text
    assert answer.json()["ended"] >= 2
    with Session(get_engine()) as db:
        user = db.scalar(select(User).where(User.username == "lakshan"))
        rows = db.scalars(select(AuthSession).where(AuthSession.user_id == user.id)).all()
        assert all(r.ended_at is not None for r in rows)
    # And the token that asked is spent with the rest.
    assert client.get("/api/nudge-check?date=2026-12-14", headers=headers).status_code == 401


# ---------------------------------------------------------------- /api/account/delete

def test_deleting_an_account_needs_its_name_typed_back(client):
    headers = signed_in(client)
    wrong = client.post("/api/account/delete", json={"name": "someone"}, headers=headers)
    assert wrong.status_code == 400
    assert wrong.json()["code"] == "confirm-name"
    assert client.post("/api/account/delete", json={"name": "lakshan"}, headers=headers).status_code == 200
    with Session(get_engine()) as db:
        assert db.scalar(select(User).where(User.username == "lakshan")) is None


def test_the_last_admin_cannot_leave_while_others_remain(client):
    headers = signed_in(client)
    with Session(get_engine()) as db:
        user = db.scalar(select(User).where(User.username == "lakshan"))
        assert user is not None
        user.is_admin = True
        db.commit()
    register(client, username="other")
    answer = client.post("/api/account/delete", json={"name": "lakshan"}, headers=headers)
    assert answer.status_code == 409
    assert answer.json()["code"] == "last-admin"


# ---------------------------------------------------------------- push

def test_push_status_says_whether_this_endpoint_is_subscribed(client):
    headers = signed_in(client)
    assert client.get("/api/push/status?endpoint=https://push.example/abc", headers=headers).json() == {"subscribed": False}
    assert client.get("/api/push/status", headers=headers).json() == {"subscribed": False}


def test_the_rest_timer_says_it_is_not_built_here(client):
    headers = signed_in(client)
    bad = client.post("/api/push/rest-timer", json={"seconds": 0}, headers=headers)
    assert bad.status_code == 400
    answer = client.post("/api/push/rest-timer", json={"seconds": 90}, headers=headers)
    assert answer.status_code == 503
    assert answer.json()["code"] == "push-off"
    assert client.post("/api/push/rest-timer/cancel", headers=headers).json()["code"] == "push-off"


# ---------------------------------------------------------------- device linking

def test_device_linking_is_gone_not_missing(client):
    headers = signed_in(client)
    for path in ("/api/device-link/options", "/api/device-link/verify", "/api/account/device-link"):
        answer = client.post(path, json={}, headers=headers)
        assert answer.status_code == 410, path
        assert answer.json()["code"] == "device-link-off"


# ---------------------------------------------------------------- gyms

def test_the_admin_gym_list_is_empty_and_true(client):
    headers = signed_in(client)
    # The first profile on a fresh instance is its owner, so a second account is the one that has
    # no admin rights to show.
    other = signed_in(client, "priya")
    assert client.get("/api/admin/gyms", headers=other).status_code == 403
    with Session(get_engine()) as db:
        user = db.scalar(select(User).where(User.username == "lakshan"))
        assert user is not None
        user.is_admin = True
        db.commit()
    assert client.get("/api/admin/gyms", headers=headers).json() == {"gyms": []}
    assert client.post("/api/admin/gyms", json={"name": "Iron Yard"}, headers=headers).json()["code"] == "gyms-not-built"


def test_leaving_a_gym_says_there_is_no_gym(client):
    headers = signed_in(client)
    answer = client.post("/api/trainer/leave-gym", json={"gymId": "g1"}, headers=headers)
    assert answer.status_code == 404
    assert answer.json()["code"] == "no-gym"


# ---------------------------------------------------------------- the admin trainer path

def test_the_admin_screen_s_singular_trainer_path_answers_too(client):
    """openGym's admin screen posts to /api/admin/user/trainer; the plural was all we served, so the
    trainer switch 404'd. Both paths now reach the same handler."""

    headers = signed_in(client)
    register(client, username="marco")
    for path in ("/api/admin/user/trainer", "/api/admin/users/trainer"):
        answer = client.post(path, json={"username": "marco", "free": True}, headers=headers)
        assert answer.status_code == 200, (path, answer.text)
        assert answer.json() == {"ok": True, "free": True}


def test_the_gym_writes_say_what_is_missing_instead_of_404(client):
    headers = signed_in(client)
    with Session(get_engine()) as db:
        user = db.scalar(select(User).where(User.username == "lakshan"))
        user.is_admin = True
        db.commit()
    for path in ("/api/admin/gyms", "/api/admin/gyms/staff", "/api/admin/gyms/update"):
        answer = client.post(path, json={"name": "Iron Yard"}, headers=headers)
        assert answer.status_code == 501, path
        assert answer.json()["code"] == "gyms-not-built"


# ---------------------------------------------------------------- what the admin screen reads

def test_the_admin_user_list_says_whether_trainers_are_on(client):
    """The gyms card is shown on this flag, and that card is the only caller of /api/admin/gyms."""

    signed_in(client)
    with Session(get_engine()) as db:
        user = db.scalar(select(User).where(User.username == "lakshan"))
        user.is_admin = True
        db.commit()
    # This route is the admin screen's, and like the other openGym routes it reads the cookie.
    assert client.post("/api/login/password", json={"name": "lakshan", "password": "correct-horse-9"}).status_code == 200
    body = client.get("/api/admin/users").json()
    assert body["trainers"] is True


def test_the_coach_card_is_told_it_is_off(client):
    headers = signed_in(client)
    with Session(get_engine()) as db:
        user = db.scalar(select(User).where(User.username == "lakshan"))
        user.is_admin = True
        db.commit()
    body = client.get("/api/admin/coach", headers=headers).json()
    assert body["enabled"] is False
    assert body["providers"][0]["id"] == "openrouter"
    assert body["runtime"]["ok"] is False


def test_last_sync_is_milliseconds_and_never_a_string(client):
    """The admin row does `Date.now() - lastSync`, so an ISO string printed "last sync NaN d ago"."""

    from datetime import datetime, timezone

    from app.modules.opengym_compat.routes import OpenGymState

    signed_in(client)
    with Session(get_engine()) as db:
        user = db.scalar(select(User).where(User.username == "lakshan"))
        user.is_admin = True
        db.merge(OpenGymState(user_id=user.id, rev=1, state={"workouts": []}))
        db.commit()
        doc = db.get(OpenGymState, user.id)
        doc.updated_at = datetime(2026, 12, 14, 9, 30, tzinfo=timezone.utc)
        db.commit()
    client.post("/api/login/password", json={"name": "lakshan", "password": "correct-horse-9"})
    row = client.get("/api/admin/users").json()["users"][0]
    assert isinstance(row["lastSync"], int), row["lastSync"]
    assert row["lastSync"] == 1797240600000  # 2026-12-14T09:30:00Z in ms


def test_a_profile_that_never_synced_says_so_with_null(client):
    signed_in(client)
    with Session(get_engine()) as db:
        user = db.scalar(select(User).where(User.username == "lakshan"))
        user.is_admin = True
        db.commit()
    client.post("/api/login/password", json={"name": "lakshan", "password": "correct-horse-9"})
    row = client.get("/api/admin/users").json()["users"][0]
    assert row["lastSync"] is None
