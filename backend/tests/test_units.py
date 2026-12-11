"""Tests that need no database."""
import base64
import json

import pytest
from cryptography.exceptions import InvalidTag

from saulyq.crypto import DataCipher
from saulyq.security import Signer, hash_password, token_hash, verify_password


def test_password_hash_roundtrip():
    h = hash_password("correct horse battery")
    assert verify_password(h, "correct horse battery")
    assert not verify_password(h, "correct horse batterY")
    assert not verify_password(None, "saulyq-timing-equaliser")  # the dummy hash never logs anyone in
    assert not verify_password("garbage", "x")


def test_signer_separates_purposes():
    s = Signer("k" * 40)
    assert s.verify("csrf", "t", s.sign("csrf", "t"))
    assert not s.verify("throttle", "t", s.sign("csrf", "t"))
    with pytest.raises(ValueError):
        Signer("short")


def test_token_hash_is_stable_and_not_the_token():
    assert token_hash("abc") == token_hash("abc") != "abc"


def test_cipher_binds_context(tmp_path):
    keys = tmp_path / "keys"
    keys.write_text(json.dumps({"active": "k1", "keys": {"k1": base64.b64encode(b"\1" * 32).decode()}}))
    box = DataCipher(str(keys))
    blob = box.encrypt({"a": 1}, "patient:1")
    assert box.decrypt(blob, "patient:1") == {"a": 1}
    with pytest.raises(InvalidTag):
        box.decrypt(blob, "patient:2")


def test_preview_needs_https_origin_and_secure_cookie(tmp_path):
    from saulyq.config import Settings
    for name in ["app_password", "hmac_key"]:
        (tmp_path / name).write_text("x" * 40)
    (tmp_path / "data_keys").write_text("{}")
    ok = Settings(environment="preview", secrets_dir=str(tmp_path), allowed_origins="https://x.trycloudflare.com", cookie_secure=True)
    ok.validate_runtime()
    for bad in [dict(allowed_origins="http://x.example", cookie_secure=True), dict(allowed_origins="https://x.example", cookie_secure=False)]:
        with pytest.raises(ValueError):
            Settings(environment="preview", secrets_dir=str(tmp_path), **bad).validate_runtime()
    with pytest.raises(ValueError):
        Settings(environment="production", secrets_dir=str(tmp_path)).validate_runtime()
    with pytest.raises(ValueError):
        Settings(environment="local", secrets_dir=str(tmp_path), allowed_origins="https://x.example").validate_runtime()
