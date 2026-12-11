from conftest import ORIGIN, signup
from sqlalchemy import text


def test_register_login_logout(client):
    csrf = signup(client, "aigerim")
    assert client.get("/api/auth/me").json()["user"] == {"username": "aigerim", "role": "patient", "fullName": None}
    assert client.post("/api/auth/logout", headers={"X-CSRF-Token": csrf}).status_code == 204
    assert client.get("/api/auth/me").status_code == 401
    r = client.post("/api/auth/login", json={"username": "AIGERIM ", "password": "correct horse battery"})
    assert r.status_code == 200 and r.json()["user"]["username"] == "aigerim"
    assert client.get("/api/auth/me").json()["csrf"] == r.json()["csrf"]


def test_session_cookie_is_httponly_and_scoped(client):
    r = client.post("/api/auth/register", json={"username": "cookie", "password": "correct horse battery"})
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "path=/api" in cookie


def test_wrong_password_and_unknown_user_look_the_same(client):
    signup(client, "dana")
    client.cookies.clear()
    wrong = client.post("/api/auth/login", json={"username": "dana", "password": "not the password"})
    missing = client.post("/api/auth/login", json={"username": "nobody", "password": "not the password"})
    assert wrong.status_code == missing.status_code == 401
    assert wrong.json() == missing.json() == {"detail": "invalid_credentials"}


def test_registration_rules(client):
    assert client.post("/api/auth/register", json={"username": "ok", "password": "correct horse battery"}).status_code == 422
    assert client.post("/api/auth/register", json={"username": "short", "password": "123456789"}).status_code == 422
    assert client.post("/api/auth/register", json={"username": "samename1", "password": "SameName1"}).status_code == 422
    signup(client, "taken")
    client.cookies.clear()
    assert client.post("/api/auth/register", json={"username": "Taken", "password": "correct horse battery"}).status_code == 409


def test_passwords_and_sessions_are_not_stored_in_clear(client, admin):
    signup(client, "secret")
    token = client.cookies.get("saulyq_session")
    with admin.connect() as conn:
        stored = conn.execute(text("SELECT password_hash FROM users")).scalar()
        sessions = conn.execute(text("SELECT token_hash FROM sessions")).scalars().all()
    assert stored.startswith("$argon2id$") and "correct horse" not in stored
    assert token not in sessions and len(sessions) == 1


def test_login_is_throttled(client):
    signup(client, "target")
    client.cookies.clear()
    codes = [client.post("/api/auth/login", json={"username": "target", "password": "wrong password!"}).status_code for _ in range(11)]
    assert codes[:10] == [401] * 10 and codes[10] == 429
    # Even the right password waits out the window, so guessing cannot continue.
    assert client.post("/api/auth/login", json={"username": "target", "password": "correct horse battery"}).status_code == 429


def test_changes_need_csrf_token_and_own_origin(client):
    csrf = signup(client, "csrfuser")
    body = {"revision": 0, "data": {"diary": {"version": 2}}}
    assert client.put("/api/state", json=body).status_code == 403
    assert client.put("/api/state", json=body, headers={"X-CSRF-Token": "0" * 64}).status_code == 403
    assert client.put("/api/state", json=body, headers={"X-CSRF-Token": csrf, "Origin": "https://evil.example"}).status_code == 403
    assert client.put("/api/state", json=body, headers={"X-CSRF-Token": csrf, "Origin": ORIGIN}).status_code == 200


def test_unknown_host_is_rejected(client):
    assert client.get("/api/health", headers={"Host": "evil.example"}).status_code == 400


def test_audit_has_no_usernames_or_content(client, admin):
    csrf = signup(client, "audited")
    client.put("/api/state", json={"revision": 0, "data": {"diary": {"version": 2, "note": "давление"}}}, headers={"X-CSRF-Token": csrf})
    with admin.connect() as conn:
        rows = conn.execute(text("SELECT action FROM audit_events ORDER BY created_at")).scalars().all()
        dump = str(conn.execute(text("SELECT * FROM audit_events")).all())
    assert rows == ["register", "state_write"]
    assert "audited" not in dump and "давление" not in dump
