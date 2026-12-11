"""Shared password in front of the whole site (preview links), so strangers with the link load nothing, not even the JS.

On when SAULYQ_SITE_GATE=true; the password is the secret file `site_password`. A correct password gets a signed
cookie for GATE_DAYS. Changing the password invalidates every gate cookie. Accounts still sign in as usual behind it.
Failed attempts are counted in memory, not in the database, so the gate still works while the database is unreachable.
"""
import hashlib
import hmac
import time
from html import escape
from urllib.parse import parse_qs

from fastapi import Request
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse, Response

from .config import Settings
from .routes.auth import LIMITS, WINDOW, _client
from .security import Signer

COOKIE = "saulyq_gate"
PATH = "/__gate"
GATE_DAYS = 30
OPEN = {"/api/health"}


class Gate:
    def __init__(self, cfg: Settings, signer: Signer):
        self.cfg, self.signer = cfg, signer
        self.failures: dict[tuple[str, int], int] = {}  # (keyed hash of the address, window) -> failed attempts
        password = cfg.secret("site_password")
        if len(password) < 8:
            raise ValueError("site_password is too short")
        self.password = hashlib.sha256(password.encode()).digest()
        self.version = hashlib.sha256(b"gate\0" + self.password).hexdigest()[:16]

    def _cookie(self, expires: int) -> str:
        return f"{expires}.{self.signer.sign('gate', f'{expires}:{self.version}')}"

    def admitted(self, request: Request) -> bool:
        expires, _, signature = request.cookies.get(COOKIE, "").partition(".")
        if not expires.isdigit() or int(expires) < time.time():
            return False
        return self.signer.verify("gate", f"{expires}:{self.version}", signature)

    async def handle(self, request: Request) -> Response | None:
        """None lets the request through; otherwise the response to send instead."""
        if request.url.path in OPEN or self.admitted(request):
            return None
        if request.url.path == PATH and request.method == "POST":
            return await self._submit(request)
        if request.url.path.startswith("/api/"):
            return JSONResponse({"detail": "site_locked"}, status_code=401)
        return page(401)

    async def _submit(self, request: Request) -> Response:
        body = await request.body()
        guess = parse_qs(body[:2048].decode(errors="replace")).get("password", [""])[0]
        ok = hmac.compare_digest(hashlib.sha256(guess.encode()).digest(), self.password)
        if not self._attempt(_client(request), ok):
            return page(429, "too_many")
        if not ok:
            return page(401, "wrong")
        expires = int(time.time()) + GATE_DAYS * 86400
        response = RedirectResponse("/", status_code=303)
        response.set_cookie(COOKIE, self._cookie(expires), max_age=GATE_DAYS * 86400, path="/", httponly=True,
                            secure=self.cfg.cookie_secure, samesite="lax")
        return response

    def _attempt(self, client: str, ok: bool) -> bool:
        """False when this address has used up its failed attempts in the current 15-minute window."""
        if not self.cfg.rate_limit_enabled:
            return True
        window = int(time.time()) // WINDOW
        key = (self.signer.sign("throttle", f"gate:{client}"), window)
        if self.failures.get(key, 0) >= LIMITS["gate"]:
            return False
        if not ok:
            self.failures = {k: v for k, v in self.failures.items() if k[1] == window}  # forget old windows
            self.failures[key] = self.failures.get(key, 0) + 1
        return True


MESSAGES = {
    "wrong": ("Неверный пароль.", "Құпиясөз қате."),
    "too_many": ("Слишком много попыток. Попробуйте через 15 минут.", "Тым көп әрекет. 15 минуттан соң көріңіз."),
}


def page(status: int, error: str = "") -> HTMLResponse:
    ru, kk = MESSAGES.get(error, ("", ""))
    note = f'<p class="err" role="alert">{escape(ru)}<br>{escape(kk)}</p>' if error else ""
    return HTMLResponse(f"""<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Саулық</title>
<style>
body{{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.4 system-ui,sans-serif;background:#f6f4f0;color:#222}}
form{{background:#fff;padding:28px;border-radius:14px;box-shadow:0 2px 16px #0001;width:min(320px,86vw)}}
h1{{margin:0 0 4px;font-size:22px}}p{{margin:0 0 16px;color:#666;font-size:14px}}
input,button{{box-sizing:border-box;width:100%;padding:10px 12px;font:inherit;border-radius:8px}}
input{{border:1px solid #ccc;margin-bottom:12px}}button{{border:0;background:#2f6f5e;color:#fff;cursor:pointer}}
.err{{color:#b3261e}}
</style></head><body>
<form method="post" action="{PATH}">
<h1>Саулық</h1><p>Закрытая версия. Введите пароль.<br>Жабық нұсқа. Құпиясөзді енгізіңіз.</p>{note}
<input type="password" name="password" autocomplete="current-password" aria-label="Пароль" required autofocus>
<button type="submit">Войти · Кіру</button>
</form></body></html>""", status_code=status,
                        # With no-referrer, browsers send "Origin: null" on the form post and the origin check refuses it.
                        headers={"Referrer-Policy": "same-origin"})
