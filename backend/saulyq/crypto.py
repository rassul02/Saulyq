import base64
import json
import os
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


class DataCipher:
    """AES-256-GCM; authenticated context prevents swapping patients/days."""

    def __init__(self, path: str):
        keyring = json.loads(Path(path).read_text())
        self.active = keyring["active"]
        self.keys = {k: base64.b64decode(v, validate=True) for k, v in keyring["keys"].items()}
        if self.active not in self.keys or any(len(k) != 32 for k in self.keys.values()):
            raise ValueError("Invalid data keyring")
        if any(not k.isascii() or not 1 <= len(k) <= 32 for k in self.keys):
            raise ValueError("Invalid data key ID")

    def encrypt(self, data: dict, context: str) -> bytes:
        kid = self.active.encode("ascii")
        nonce = os.urandom(12)
        plain = json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
        return b"SQ1" + bytes([len(kid)]) + kid + nonce + AESGCM(self.keys[self.active]).encrypt(nonce, plain, context.encode())

    def decrypt(self, data: bytes, context: str) -> dict:
        if data[:3] != b"SQ1":
            raise ValueError("Unsupported encrypted record")
        length = data[3]
        kid = data[4:4 + length].decode("ascii")
        nonce = data[4 + length:16 + length]
        plain = AESGCM(self.keys[kid]).decrypt(nonce, data[16 + length:], context.encode())
        return json.loads(plain)
