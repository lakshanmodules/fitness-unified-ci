"""openGym's watch relay, and the two pairing links that feed it.

The watch is a mailbox the page and a Zepp OS watch meet in (docs/WATCH_SYNC.md), and
both halves are driven here the way the clients drive them: a session cookie for the
page, ``Authorization: Bearer ogw_…`` for the watch, no session at all for a code being
redeemed. Ported from openGym's api/watch-relay.js and its /api/watch/* routes.
"""

from __future__ import annotations

import base64
import uuid
from datetime import timedelta

import pytest
from sqlalchemy import select


def sign_up(client, name: str = "lakshan", password: str = "correct-horse-9"):
    response = client.post("/api/register/password", json={"name": name, "password": password})
    assert response.status_code == 200, response.text
    return response.json()["user"]


def as_user(client, name: str = "lakshan", password: str = "correct-horse-9") -> None:
    client.post("/api/logout")
    response = client.post("/api/login/password", json={"name": name, "password": password})
    assert response.status_code == 200, response.text


def pair_a_watch(client, name: str = "Zepp") -> str:
    """Mint a code from a signed-in page, redeem it as the watch would, return the token."""

    code = client.post("/api/watch/pair").json()["code"]
    redeemed = client.post("/api/watch/redeem", json={"code": code, "name": name})
    assert redeemed.status_code == 200, redeemed.text
    token = redeemed.json()["token"]
    assert token.startswith("ogw_")
    return token


def test_a_code_pairs_one_watch_and_works_once(client):
    sign_up(client)
    code = client.post("/api/watch/pair").json()["code"]
    assert len(code) == 14 and code.count("-") == 2

    first = client.post("/api/watch/redeem", json={"code": code, "name": "Amazfit GTR"})
    assert first.status_code == 200, first.text
    body = first.json()
    assert body["token"].startswith("ogw_")
    assert body["name"] == "lakshan"

    # The same code again is a refusal, not a second watch.
    again = client.post("/api/watch/redeem", json={"code": code})
    assert again.status_code == 400
    assert again.json()["code"] == "pair-invalid"

    links = client.get("/api/watch/links").json()["links"]
    assert len(links) == 1
    assert links[0]["name"] == "Amazfit GTR"


def test_dashes_and_case_are_not_part_of_a_code(client):
    sign_up(client)
    code = client.post("/api/watch/pair").json()["code"]
    messy = code.replace("-", " ").lower()
    assert client.post("/api/watch/redeem", json={"code": messy}).status_code == 200


def test_an_expired_code_is_refused(client):
    from app.core.db import get_engine
    from app.modules.opengym_compat.watch import WatchCode
    from sqlalchemy.orm import Session

    sign_up(client)
    code = client.post("/api/watch/pair").json()["code"]
    with Session(get_engine()) as session:
        for row in session.scalars(select(WatchCode)).all():
            row.expires_at = row.expires_at - timedelta(minutes=11)
            session.add(row)
        session.commit()
    refused = client.post("/api/watch/redeem", json={"code": code})
    assert refused.status_code == 400


def test_a_watch_token_is_not_a_session(client):
    sign_up(client)
    token = pair_a_watch(client)
    client.post("/api/logout")
    headers = {"Authorization": f"Bearer {token}"}

    # The mailbox is what the token reaches…
    assert client.get("/api/watch/box", headers=headers).status_code == 200
    # …and nothing else is.
    assert client.get("/api/watch/events", headers=headers).status_code == 401
    assert client.get("/api/watch/links", headers=headers).status_code == 401
    assert client.get("/api/me", headers=headers).status_code == 401
    assert client.get("/api/data", headers=headers).status_code == 401


def test_the_mailbox_carries_a_snapshot_both_ways(client):
    sign_up(client)
    token = pair_a_watch(client)
    watch = {"Authorization": f"Bearer {token}"}

    # Nothing paired yet is a refusal the page understands.
    snapshot = '{"v":1,"workout":null}'
    put = client.put("/api/watch/snapshot", json={"json": snapshot})
    assert put.status_code == 200, put.text

    box = client.get("/api/watch/box", headers=watch).json()
    assert box["json"] == snapshot
    assert box["at"] > 0

    sent = client.post(
        "/api/watch/box",
        headers=watch,
        json={"events": [{"id": "e1", "type": "start", "at": 1}, {"id": "e2", "type": "setDone"}]},
    )
    assert sent.status_code == 200, sent.text
    assert sent.json()["accepted"] == ["e1", "e2"]

    events = client.get("/api/watch/events").json()
    assert events["paired"] == 1
    assert [e["id"] for e in events["events"]] == ["e1", "e2"]

    # Acked ids leave the queue; the rest stay.
    assert client.post("/api/watch/ack", json={"ids": ["e1"]}).status_code == 200
    left = client.get("/api/watch/events").json()["events"]
    assert [e["id"] for e in left] == ["e2"]


def test_a_snapshot_is_bounded_and_needs_a_watch(client):
    sign_up(client)
    # No watch paired: the page is told so instead of writing into nothing.
    assert client.put("/api/watch/snapshot", json={"json": '{"v":1}'}).json()["code"] == "no-watch"

    pair_a_watch(client)
    assert client.put("/api/watch/snapshot", json={"json": "not json"}).status_code == 400
    assert client.put("/api/watch/snapshot", json={"json": '{"v":1,"x":"' + "a" * 70000 + '"}'}).status_code == 400
    assert client.put("/api/watch/snapshot", json={"json": '["v",1]'}).status_code == 400


def test_an_unknown_event_is_refused_and_a_known_one_queued(client):
    sign_up(client)
    token = pair_a_watch(client)
    watch = {"Authorization": f"Bearer {token}"}
    big = {"id": "big", "type": "start", "payload": "x" * 5000}
    accepted = client.post(
        "/api/watch/box",
        headers=watch,
        json={"events": [{"id": "bad", "type": "notAType"}, big, {"id": "ok", "type": "finish"}]},
    ).json()["accepted"]
    # Every id the watch may forget comes back, malformed and oversized included, so it
    # stops resending them; neither of those two is queued.
    assert accepted == ["bad", "big", "ok"]
    assert [e["id"] for e in client.get("/api/watch/events").json()["events"]] == ["ok"]


def test_the_queue_holds_five_hundred_events(client):
    sign_up(client)
    token = pair_a_watch(client)
    watch = {"Authorization": f"Bearer {token}"}
    for batch in range(12):
        events = [{"id": f"b{batch}-{i}", "type": "setDone"} for i in range(50)]
        client.post("/api/watch/box", headers=watch, json={"events": events})
    assert len(client.get("/api/watch/events").json()["events"]) == 500


def test_a_new_password_ends_every_watch_link(client):
    sign_up(client)
    token = pair_a_watch(client)
    assert client.post("/api/account/password", json={"current": "correct-horse-9", "next": "another-one-7"}).status_code == 200
    refused = client.get("/api/watch/box", headers={"Authorization": f"Bearer {token}"})
    assert refused.status_code == 401
    assert refused.json()["code"] == "watch-unpaired"


def test_six_watches_evict_the_least_recently_seen(client):
    sign_up(client)
    tokens = [pair_a_watch(client, name=f"watch {i}") for i in range(6)]
    links = client.get("/api/watch/links").json()["links"]
    assert len(links) == 5
    # The first watch's link is the one that went.
    assert client.get("/api/watch/box", headers={"Authorization": f"Bearer {tokens[0]}"}).status_code == 401
    assert client.get("/api/watch/box", headers={"Authorization": f"Bearer {tokens[5]}"}).status_code == 200


def test_unlinking_leaves_another_profiles_watch_alone(client):
    sign_up(client)
    pair_a_watch(client)
    mine = client.get("/api/watch/links").json()["links"][0]["id"]

    sign_up(client, "sam")
    pair_a_watch(client)
    sams = client.get("/api/watch/links").json()["links"]
    assert len(sams) == 1

    # Sam unlinking an id that is not his changes nothing of his.
    client.post("/api/watch/unlink", json={"id": mine})
    assert len(client.get("/api/watch/links").json()["links"]) == 1
    # And his own goes.
    client.post("/api/watch/unlink", json={"id": sams[0]["id"]})
    assert client.get("/api/watch/links").json()["links"] == []


def test_the_phone_pairs_with_a_code_and_a_password(client):
    sign_up(client)
    refused = client.post("/api/pair/create", json={"password": "wrong-one"})
    assert refused.status_code == 403

    made = client.post("/api/pair/create", json={"password": "correct-horse-9"})
    assert made.status_code == 200, made.text
    code = made.json()["code"]

    # The phone has no cookie: the code is the credential.
    client.post("/api/logout")
    redeemed = client.post("/api/pair/redeem", json={"code": code})
    assert redeemed.status_code == 200, redeemed.text
    body = redeemed.json()
    assert body["token"]
    assert body["user"]["name"] == "lakshan"

    # One code, one phone.
    assert client.post("/api/pair/redeem", json={"code": code}).status_code == 400


def test_a_device_link_makes_a_passkey_on_the_other_device(client, monkeypatch):
    from app.modules.opengym_compat import passkeys as module

    sign_up(client)
    made = client.post("/api/account/device-link", json={"password": "correct-horse-9"})
    assert made.status_code == 200, made.text
    code = made.json()["code"]
    assert made.json()["expires"] > 0

    # The other device has no session at all.
    client.post("/api/logout")
    options = client.post("/api/device-link/options", json={"code": code})
    assert options.status_code == 200, options.text
    body = options.json()
    assert body["name"] == "lakshan"
    assert body["options"]["rp"]["name"]

    class Verified:
        credential_id = b"new-credential"
        credential_public_key = b"public-key"
        sign_count = 0

    monkeypatch.setattr(module, "verify_registration_response", lambda **_: Verified())
    verified = client.post(
        "/api/device-link/verify",
        json={
            "code": code,
            "cid": body["cid"],
            "credential": {"id": base64.urlsafe_b64encode(b"new-credential").decode().rstrip("="), "response": {}},
            "name": "this laptop",
        },
    )
    assert verified.status_code == 200, verified.text
    assert verified.json()["ok"] is True
    # Signed in by the passkey it just made.
    assert client.get("/api/me").json()["user"]["name"] == "lakshan"
    # The code is spent.
    assert client.post("/api/device-link/options", json={"code": code}).status_code == 400


def test_a_wrong_device_link_code_is_refused(client):
    sign_up(client)
    client.post("/api/account/device-link", json={"password": "correct-horse-9"})
    assert client.post("/api/device-link/options", json={"code": "AAAA-BBBB-CCCC"}).status_code == 400
    assert client.post("/api/device-link/options", json={"code": "nope"}).status_code == 400
