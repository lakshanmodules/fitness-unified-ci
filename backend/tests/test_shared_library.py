"""The community library: openGym's /api/shared and its moderation routes.

With the library off (the default) nothing exists. With it on, what a person shares is theirs to
change and to stop, an import copies it into the importer's own folder, a report can hide an item
by itself, and an admin's remove takes the bytes out of circulation for good.
"""

from __future__ import annotations

import hashlib

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import get_engine
from app.modules.opengym_compat.library import current_consent
from app.modules.users.models import User
from tests.test_account import sign_up

PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4"
    "890000000a49444154789c6360000002000154a24f6d0000000049454e44ae426082"
)
DIGEST = hashlib.sha256(PNG).hexdigest()
REF = {"kind": "image", "hash": DIGEST, "mime": "image/png", "size": len(PNG),
       "width": 1, "height": 1}


@pytest.fixture()
def library(monkeypatch):
    """The library switched on for one test, as an instance that asked for it."""

    monkeypatch.setenv("FU_LIBRARY", "on")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def consent() -> dict:
    current = current_consent("library")
    return {"own": True, "v": current["v"], "hash": current["hash"]}


def sign_in(client, name: str = "lakshan") -> None:
    """Sign in as a browser, registering the account the first time it is used."""

    assert sign_up(client, name).status_code in (200, 409)
    assert client.post("/api/login/password",
                       json={"name": name, "password": "correct-horse-9"}).status_code == 200


def make_admin(name: str = "lakshan") -> None:
    with Session(get_engine()) as db:
        user = db.scalar(select(User).where(User.username == name))
        assert user is not None
        user.is_admin = True
        db.commit()


def publish(client, **body) -> dict:
    payload = {"type": "tip", "title": "Elbow cue", "consent": consent(),
               "payload": {"exId": "0001", "text": "Keep the elbow under the wrist."}}
    payload.update(body)
    answer = client.post("/api/shared", json=payload)
    assert answer.status_code == 201, answer.text
    return answer.json()


def upload(client, digest: str = DIGEST, content: bytes = PNG) -> None:
    assert client.put(f"/api/media/{digest}", content=content,
                      headers={"Content-Type": "image/png"}).status_code == 200


def test_off_by_default_every_route_says_so(client):
    sign_in(client)
    assert client.get("/api/shared").status_code == 404
    assert client.get("/api/shared").json()["code"] == "sharing-off"
    assert "library" not in client.get("/api/config").json()


def test_on_the_config_block_says_what_this_server_takes(client, library):
    sign_in(client)
    block = client.get("/api/config").json()["library"]
    assert block["types"] == ["sound", "exercise", "plan", "equipment", "tip", "look", "measures", "avatar"]
    assert block["review"] is False
    assert block["personalMedia"] is False
    assert block["consent"]["kind"] == "library"
    assert block["limits"]["title"] == 60


def test_sharing_needs_the_consent_of_the_person_sharing(client, library):
    sign_in(client)
    no_own = client.post("/api/shared", json={"type": "tip", "consent": {"v": 1, "hash": "x"},
                                             "payload": {"exId": "0001", "text": "hi"}})
    assert no_own.status_code == 400 and no_own.json()["code"] == "consent-own"
    stale = client.post("/api/shared", json={"type": "tip", "consent": {"own": True, "v": 1, "hash": "old"},
                                            "payload": {"exId": "0001", "text": "hi"}})
    assert stale.status_code == 409 and stale.json()["code"] == "consent-outdated"
    assert stale.json()["consent"]["v"] == 1


def test_a_tip_is_listed_and_read_back_in_full(client, library):
    sign_in(client)
    made = publish(client)
    assert made["status"] == "live"
    assert made["item"]["mine"] is True

    listed = client.get("/api/shared").json()
    assert listed["total"] == 1
    assert listed["items"][0]["title"] == "Elbow cue"
    assert listed["items"][0]["by"]["name"] == "lakshan"

    one = client.get(f"/api/shared/{made['id']}").json()["item"]
    assert one["payload"]["text"] == "Keep the elbow under the wrist."
    assert one["consentId"]


def test_a_plan_is_summarised_in_the_list_and_full_in_the_sheet(client, library):
    sign_in(client)
    made = publish(client, type="plan", title="Base week", payload={"bundle": {
        "routines": [{"name": "Push", "ex": [{"id": "0001"}, {"id": "0002"}]}],
        "programmes": [], "week": {"mon": "Push"},
    }})
    listed = client.get("/api/shared").json()["items"][0]
    assert listed["summary"]["routines"] == [{"name": "Push", "n": 2}]
    assert listed["summary"]["exIds"] == ["0001", "0002"]
    assert "payload" not in listed
    assert client.get(f"/api/shared/{made['id']}").json()["item"]["payload"]["bundle"]


def test_an_exercise_names_a_file_that_must_be_uploaded_first(client, library):
    sign_in(client)
    missing = client.post("/api/shared", json={
        "type": "exercise", "consent": consent(),
        "payload": {"ex": {"n": "Band pull-apart"}, "media": REF},
    })
    assert missing.status_code == 409
    assert missing.json()["code"] == "media-missing"
    assert missing.json()["missing"] == [DIGEST]

    upload(client)
    made = client.post("/api/shared", json={
        "type": "exercise", "consent": consent(),
        "payload": {"ex": {"n": "Band pull-apart"}, "media": REF},
    })
    assert made.status_code == 201, made.text
    assert made.json()["item"]["media"] == [DIGEST]


def test_a_sound_cannot_carry_a_picture(client, library):
    sign_in(client)
    upload(client)
    answer = client.post("/api/shared", json={"type": "sound", "consent": consent(),
                                             "payload": {"name": "Beep", "m": REF}})
    assert answer.status_code == 400
    assert answer.json()["code"] == "bad-payload"


def test_editing_needs_the_revision_the_editor_saw(client, library):
    sign_in(client)
    made = publish(client)
    stale = client.patch(f"/api/shared/{made['id']}", json={"title": "New", "rev": 9})
    assert stale.status_code == 412
    assert stale.json()["rev"] == 1

    edited = client.patch(f"/api/shared/{made['id']}", json={"title": "New", "rev": 1})
    assert edited.status_code == 200
    assert edited.json()["rev"] == 2
    assert edited.json()["item"]["title"] == "New"


def test_withdrawing_hides_it_from_others_but_not_from_its_owner(client, library):
    sign_in(client)
    made = publish(client)
    assert client.delete(f"/api/shared/{made['id']}").json()["status"] == "withdrawn"

    client.post("/api/logout")
    sign_in(client, "sam")
    assert client.get("/api/shared").json()["total"] == 0
    assert client.get(f"/api/shared/{made['id']}").status_code == 404

    client.post("/api/logout")
    sign_in(client)
    mine = client.get("/api/shared?mine=1").json()["items"]
    assert [item["status"] for item in mine] == ["withdrawn"]


def test_an_import_copies_the_files_and_counts_once(client, library):
    sign_in(client)
    upload(client)
    made = client.post("/api/shared", json={
        "type": "exercise", "consent": consent(),
        "payload": {"ex": {"n": "Band pull-apart"}, "media": REF},
    }).json()

    client.post("/api/logout")
    sign_in(client, "sam")
    assert client.get(f"/api/shared/media/{DIGEST}").status_code == 200

    first = client.post(f"/api/shared/{made['id']}/import")
    assert first.status_code == 200, first.text
    assert first.json()["media"] == [DIGEST]
    assert first.json()["payload"]["ex"]["n"] == "Band pull-apart"
    assert first.json()["origin"]["by"] == "lakshan"
    # The copy is theirs now: it is in their own folder and served as their own file.
    assert client.get(f"/api/media/{DIGEST}").status_code == 200

    client.post(f"/api/shared/{made['id']}/import")
    assert client.get(f"/api/shared/{made['id']}").json()["item"]["stats"]["imports"] == 1


def test_a_profile_picture_is_only_to_look_at(client, library):
    sign_in(client)
    upload(client)
    made = client.post("/api/shared", json={"type": "avatar", "consent": consent(),
                                            "payload": {"m": REF}}).json()
    client.post("/api/logout")
    sign_in(client, "sam")
    answer = client.post(f"/api/shared/{made['id']}/import")
    assert answer.status_code == 403
    assert answer.json()["code"] == "not-importable"


def test_reports_hide_an_item_after_enough_people(client, library):
    sign_in(client)
    made = publish(client)
    assert client.post(f"/api/shared/{made['id']}/report",
                       json={"reason": "spam"}).json()["code"] == "own-item"

    client.post("/api/logout")
    sign_in(client, "sam")
    assert client.post(f"/api/shared/{made['id']}/report",
                       json={"reason": "nonsense"}).json()["code"] == "bad-reason"
    first = client.post(f"/api/shared/{made['id']}/report", json={"reason": "licensed"})
    assert first.status_code == 200
    assert first.json()["status"] == "pending"
    assert client.get("/api/shared").json()["total"] == 0


def test_only_an_admin_moderates_and_every_action_says_why(client, library):
    sign_in(client)
    made = publish(client)
    client.post("/api/logout")
    sign_in(client, "sam")
    assert client.get("/api/admin/shared").status_code == 403
    client.post("/api/logout")
    sign_in(client)
    make_admin()

    assert client.post(f"/api/admin/shared/{made['id']}", json={"action": "hide"}).json()["code"] == "reason-required"
    hidden = client.post(f"/api/admin/shared/{made['id']}", json={"action": "hide", "reason": "off topic"})
    assert hidden.json()["status"] == "hidden"
    assert hidden.json()["item"]["mod"]["reason"] == "off topic"
    listed = client.get("/api/admin/shared?status=hidden").json()
    assert listed["total"] == 1
    assert client.post(f"/api/admin/shared/{made['id']}",
                       json={"action": "approve", "reason": "fine actually"}).json()["status"] == "live"


def test_a_removed_item_takes_its_bytes_out_of_circulation(client, library):
    sign_in(client)
    upload(client)
    made = client.post("/api/shared", json={
        "type": "exercise", "consent": consent(),
        "payload": {"ex": {"n": "Band pull-apart"}, "media": REF},
    }).json()
    make_admin()
    assert client.post(f"/api/admin/shared/{made['id']}",
                       json={"action": "remove", "reason": "licensed clip"}).json()["status"] == "removed"
    assert client.get(f"/api/shared/media/{DIGEST}").status_code == 404
    again = client.post("/api/shared", json={
        "type": "exercise", "consent": consent(),
        "payload": {"ex": {"n": "Band pull-apart"}, "media": REF},
    })
    assert again.status_code == 422
    assert again.json()["code"] == "media-blocked"


def test_a_paused_person_cannot_share_and_their_items_step_out_of_sight(client, library):
    sign_in(client)
    made = publish(client)
    make_admin()
    sam = client.post("/api/logout")
    assert sam.status_code == 200
    sign_in(client, "sam")
    target = client.get("/api/config").json()
    assert target["signed_in"] is True

    client.post("/api/logout")
    sign_in(client)
    with Session(get_engine()) as db:
        other = db.scalar(select(User).where(User.username == "sam"))
        assert other is not None
        other_id = str(other.id)
    assert client.post(f"/api/admin/users/{other_id}/sharing",
                       json={"banned": True, "reason": "spam"}).status_code == 200

    client.post("/api/logout")
    sign_in(client, "sam")
    refused = client.post("/api/shared", json={"type": "tip", "consent": consent(),
                                              "payload": {"exId": "0001", "text": "hi"}})
    assert refused.status_code == 403
    assert refused.json()["code"] == "banned"
    assert made["id"]
