"""Creates the secret files for a local or test setup. Never overwrites: losing data_keys makes stored records unreadable.

    python scripts/make_secrets.py [directory]   # default: backend/.secrets
"""
import base64
import json
import os
import secrets
import sys
from pathlib import Path

target = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / ".secrets")
target.mkdir(mode=0o700, parents=True, exist_ok=True)
files = {
    "postgres_password": secrets.token_urlsafe(32),
    "migrator_password": secrets.token_urlsafe(32),
    "app_password": secrets.token_urlsafe(32),
    "hmac_key": secrets.token_urlsafe(48),
    "data_keys": json.dumps({"active": "k1", "keys": {"k1": base64.b64encode(os.urandom(32)).decode()}}),
}
for name, value in files.items():
    path = target / name
    if path.exists():
        print(f"keep     {path}")
        continue
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(value + "\n")
    print(f"created  {path}")
