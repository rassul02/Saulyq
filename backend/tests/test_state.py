from conftest import ORIGIN, diary, signup
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text


def test_empty_account_then_save_and_read(client):
    csrf = signup(client, "first")
    assert client.get("/api/state").json()["data"] is None
    r = client.put("/api/state", json={"revision": 0, "data": diary("hello")}, headers={"X-CSRF-Token": csrf})
    assert r.status_code == 200 and r.json()["revision"] == 1
    got = client.get("/api/state").json()
    assert got["revision"] == 1 and got["data"] == diary("hello")


def test_stale_revision_is_a_conflict(client):
    csrf = signup(client, "twotabs")
    h = {"X-CSRF-Token": csrf}
    assert client.put("/api/state", json={"revision": 0, "data": diary("tab A")}, headers=h).status_code == 200
    r = client.put("/api/state", json={"revision": 0, "data": diary("tab B")}, headers=h)
    assert r.status_code == 409 and r.json() == {"detail": "conflict", "revision": 1}
    assert client.get("/api/state").json()["data"] == diary("tab A")


def test_user_b_cannot_see_or_change_user_a(app):
    a = TestClient(app, base_url="http://127.0.0.1", headers={"Origin": ORIGIN})
    b = TestClient(app, base_url="http://127.0.0.1", headers={"Origin": ORIGIN})
    csrf_a, csrf_b = signup(a, "user-a"), signup(b, "user-b")
    a.put("/api/state", json={"revision": 0, "data": diary("A's secret")}, headers={"X-CSRF-Token": csrf_a})
    assert b.get("/api/state").json()["data"] is None
    b.put("/api/state", json={"revision": 0, "data": diary("B's")}, headers={"X-CSRF-Token": csrf_b})
    b.delete("/api/state", headers={"X-CSRF-Token": csrf_b})
    assert a.get("/api/state").json()["data"] == diary("A's secret")
    # B's CSRF token does not work with A's session.
    assert a.put("/api/state", json={"revision": 1, "data": diary("x")}, headers={"X-CSRF-Token": csrf_b}).status_code == 403


def test_row_level_security_hides_rows_without_owner(settings, client):
    signup(client, "rls")
    engine = create_engine(settings.db_url())  # the app role
    with engine.begin() as conn:
        assert conn.execute(text("SELECT count(*) FROM patients")).scalar() == 0
    with engine.connect() as conn:
        assert conn.execute(text("SELECT count(*) FROM users")).scalar() == 1
    engine.dispose()


def test_app_role_cannot_read_audit(settings):
    engine = create_engine(settings.db_url())
    with engine.connect() as conn:
        try:
            conn.execute(text("SELECT * FROM audit_events"))
            raise AssertionError("app role read the audit trail")
        except Exception as e:  # noqa: BLE001
            assert "permission denied" in str(e)
    engine.dispose()


def test_records_are_encrypted_at_rest(client, admin):
    csrf = signup(client, "cipher")
    client.put("/api/state", json={"revision": 0, "data": diary("гипертензия")}, headers={"X-CSRF-Token": csrf})
    with admin.connect() as conn:
        raw = conn.execute(text("SELECT state_ciphertext FROM patients")).scalar()
    assert raw.startswith(b"SQ1") and "гипертензия".encode() not in raw


def test_ciphertext_moved_to_another_patient_does_not_decrypt(app, admin):
    a = TestClient(app, base_url="http://127.0.0.1", headers={"Origin": ORIGIN})
    b = TestClient(app, base_url="http://127.0.0.1", headers={"Origin": ORIGIN})
    csrf_a = signup(a, "victim")
    signup(b, "thief")
    a.put("/api/state", json={"revision": 0, "data": diary("victim's")}, headers={"X-CSRF-Token": csrf_a})
    with admin.begin() as conn:
        conn.execute(text("""UPDATE patients SET state_ciphertext = (SELECT p.state_ciphertext FROM patients p JOIN users u ON u.id = p.owner_id WHERE u.username = 'victim')
                             WHERE owner_id = (SELECT id FROM users WHERE username = 'thief')"""))
    b_client = TestClient(app, base_url="http://127.0.0.1", headers={"Origin": ORIGIN}, raise_server_exceptions=False)
    b_client.cookies = b.cookies
    assert b_client.get("/api/state").status_code == 500


def test_erase_and_body_limits(client):
    csrf = signup(client, "eraser")
    h = {"X-CSRF-Token": csrf}
    client.put("/api/state", json={"revision": 0, "data": diary("x")}, headers=h)
    assert client.delete("/api/state", headers=h).status_code == 204
    got = client.get("/api/state").json()
    assert got["data"] is None and got["revision"] == 2
    big = {"revision": 2, "data": {"diary": {"blob": "x" * (5 * 1024 * 1024)}}}
    assert client.put("/api/state", json=big, headers=h).status_code == 413
    assert client.put("/api/state", json={"revision": 2, "data": {"family": {}}}, headers=h).status_code == 422
