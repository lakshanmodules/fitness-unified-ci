"""openGym's /api/integrations: nine routes that answer as an instance with no provider.

The Settings -> Integrations page reads GET /api/integrations for what it can offer, and calls
the other eight only after that. So the list says "nothing here", and every action says the same
in the app's own vocabulary instead of a 404 the console would show as a crash.
"""

from __future__ import annotations

from tests.test_account import sign_up


def sign_in(client, name: str = "lakshan") -> None:
    assert sign_up(client, name).status_code in (200, 409)
    assert client.post("/api/login/password",
                       json={"name": name, "password": "correct-horse-9"}).status_code == 200


def test_the_list_says_there_is_nothing_to_connect(client):
    sign_in(client)
    answer = client.get("/api/integrations")
    assert answer.status_code == 200
    assert answer.json() == {"providers": [], "connections": []}


def test_every_action_says_integrations_are_off(client):
    sign_in(client)
    for route in ("connect", "update", "disconnect", "test", "retry"):
        answer = client.post(f"/api/integrations/{route}", json={"provider": "webhook"})
        assert answer.status_code == 404, route
        assert answer.json()["code"] == "off", route
    logged = client.get("/api/integrations/log?id=c_1")
    assert logged.status_code == 404 and logged.json()["code"] == "off"


def test_an_oauth_sign_in_sends_the_page_back_saying_so(client):
    sign_in(client)
    start = client.get("/api/integrations/oauth/start?provider=strava", follow_redirects=False)
    assert start.status_code == 302
    assert "/#/settings/integrations?intg=strava&error=off" in start.headers["location"]
    callback = client.get("/api/integrations/oauth/callback?code=abc&state=xyz", follow_redirects=False)
    assert callback.status_code == 302
    assert "error=off" in callback.headers["location"]


def test_a_stranger_gets_nothing(client):
    assert client.get("/api/integrations").status_code == 401
    assert client.post("/api/integrations/connect", json={}).status_code == 401
