"""Integration tests against a real PostgreSQL database `saulyq_test` (row-level security cannot be faked).

Needs the SSH tunnel and secrets described in backend/README.md. Tables are emptied before every test.
"""
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

os.environ.setdefault("SAULYQ_SECRETS_DIR", str(Path(__file__).resolve().parent.parent / ".secrets"))
os.environ.setdefault("SAULYQ_DB_PORT", "15432")
os.environ["SAULYQ_ENVIRONMENT"] = "test"
os.environ["SAULYQ_DB_NAME"] = "saulyq_test"

from saulyq.config import Settings  # noqa: E402
from saulyq.main import create_app  # noqa: E402

ORIGIN = "http://127.0.0.1:5173"


@pytest.fixture(scope="session")
def settings() -> Settings:
    cfg = Settings()
    cfg.validate_runtime()
    from alembic import command
    from alembic.config import Config
    command.upgrade(Config(str(Path(__file__).resolve().parent.parent / "alembic.ini")), "head")
    return cfg


@pytest.fixture
def admin(settings):
    """The migrator connection, which owns the tables: for cleaning and for looking at raw rows."""
    engine = create_engine(settings.db_url(migration=True))
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE users, patients, sessions, audit_events, auth_throttles, care_links, lab_results CASCADE"))
    yield engine
    engine.dispose()


@pytest.fixture
def app(settings, admin):
    return create_app(settings)


@pytest.fixture
def client(app):
    return TestClient(app, base_url="http://127.0.0.1", headers={"Origin": ORIGIN})


def signup(client: TestClient, username: str, password: str = "correct horse battery") -> str:
    r = client.post("/api/auth/register", json={"username": username, "password": password})
    assert r.status_code == 201, r.text
    return r.json()["csrf"]


def diary(note: str) -> dict:
    return {"diary": {"version": 2, "note": note}, "family": None}
