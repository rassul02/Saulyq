"""Site-wide password (SAULYQ_SITE_GATE): nothing but the gate page and health loads without it."""
import pytest
from conftest import ORIGIN
from fastapi.testclient import TestClient

from saulyq.main import create_app

PASSWORD = "gate test password"


@pytest.fixture
def gated(settings, admin, tmp_path):
    for f in settings.secret_path("hmac_key").parent.iterdir():
        (tmp_path / f.name).write_bytes(f.read_bytes())
    (tmp_path / "site_password").write_text(PASSWORD + "\n")
    cfg = settings.model_copy(update={"site_gate": True, "secrets_dir": str(tmp_path)})
    cfg.validate_runtime()
    return TestClient(create_app(cfg), base_url="http://127.0.0.1", headers={"Origin": ORIGIN},
                      follow_redirects=False)


def test_locked_without_password(gated):
    page = gated.get("/")
    assert page.status_code == 401 and 'action="/__gate"' in page.text
    assert page.headers["content-security-policy"]
    assert page.headers["referrer-policy"] == "same-origin"  # else the browser posts the form with Origin: null
    assert gated.get("/api/auth/me").json() == {"detail": "site_locked"}
    assert gated.post("/api/auth/register", json={"username": "abc", "password": "x" * 12}).status_code == 401
    assert gated.get("/api/health").status_code == 200


def test_wrong_then_right_password(gated):
    wrong = gated.post("/__gate", data={"password": "nope"})
    assert wrong.status_code == 401 and "Неверный пароль" in wrong.text
    assert "saulyq_gate" not in gated.cookies
    ok = gated.post("/__gate", data={"password": PASSWORD})
    assert ok.status_code == 303 and ok.headers["location"] == "/"
    cookie = ok.headers["set-cookie"]
    assert "HttpOnly" in cookie and "Path=/" in cookie
    assert gated.get("/api/auth/me").status_code == 401  # through the gate; no account session yet
    assert gated.get("/api/auth/me").json() != {"detail": "site_locked"}


def test_forged_cookie_rejected(gated):
    gated.cookies.set("saulyq_gate", "99999999999.deadbeef")
    assert gated.get("/").status_code == 401


def test_gate_attempts_limited(gated):
    for _ in range(20):
        gated.post("/__gate", data={"password": "nope"})
    assert gated.post("/__gate", data={"password": PASSWORD}).status_code == 429


def test_gate_needs_secret(settings, tmp_path):
    cfg = settings.model_copy(update={"site_gate": True, "secrets_dir": str(tmp_path)})
    with pytest.raises(ValueError):
        cfg.validate_runtime()
