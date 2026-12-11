import re
import time
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, field_validator
from sqlalchemy import delete, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DB

from ..config import Settings
from ..database import set_owner
from ..deps import COOKIE, Auth, audit, csrf_for, current, db, settings, signer, writer
from ..models import Patient, Session, User
from ..security import Signer, hash_password, needs_rehash, new_token, token_hash, verify_password

router = APIRouter(prefix="/api/auth")
USERNAME = re.compile(r"^[a-z0-9][a-z0-9_.-]{2,39}$")
WINDOW = 15 * 60
LIMITS = {"user": 10, "ip": 50, "register": 20, "gate": 20}


class Credentials(BaseModel):
    username: str
    password: str

    @field_validator("username")
    @classmethod
    def username_shape(cls, v: str) -> str:
        v = v.strip().lower()
        if not USERNAME.fullmatch(v):
            raise ValueError("username: 3–40 characters, latin letters, digits, . _ -")
        return v


class NewAccount(Credentials):
    @field_validator("password")
    @classmethod
    def password_strength(cls, v: str) -> str:
        if not 10 <= len(v) <= 128:
            raise ValueError("password: 10–128 characters")
        return v


def _throttled(session: DB, sign: Signer, cfg: Settings, kind: str, value: str) -> tuple[str, bool]:
    """Keyed hash of the username or address: the table holds no usernames or IPs."""
    scope = sign.sign("throttle", f"{kind}:{value}")
    if not cfg.rate_limit_enabled:
        return scope, False
    attempts = session.execute(text("SELECT attempts FROM auth_throttles WHERE scope = :s AND \"window\" = :w"),
                               {"s": scope, "w": int(time.time()) // WINDOW}).scalar()
    return scope, (attempts or 0) >= LIMITS[kind]


def _count(session: DB, scope: str) -> None:
    session.execute(text(
        "INSERT INTO auth_throttles (scope, \"window\", attempts) VALUES (:s, :w, 1) "
        "ON CONFLICT (scope, \"window\") DO UPDATE SET attempts = auth_throttles.attempts + 1"),
        {"s": scope, "w": int(time.time()) // WINDOW})


def _client(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def account(user: User) -> dict:
    """What the web app learns about the signed-in account; a doctor's name is shown to their patients."""
    return {"username": user.username, "role": user.role, "fullName": user.full_name}


def _start_session(session: DB, response: Response, cfg: Settings, sign: Signer, user: User) -> dict:
    token = new_token()
    session.add(Session(token_hash=token_hash(token), user_id=user.id,
                        expires_at=datetime.now(UTC) + timedelta(hours=cfg.session_hours)))
    response.set_cookie(COOKIE, token, max_age=cfg.session_hours * 3600, path="/api", httponly=True,
                        secure=cfg.cookie_secure, samesite="lax")
    return {"user": account(user), "csrf": csrf_for(sign, token)}


def _end_old_session(session: DB, request: Request) -> None:
    # A fresh token on every login: an old (possibly planted) cookie never becomes a logged-in session.
    if old := request.cookies.get(COOKIE):
        session.execute(delete(Session).where(Session.token_hash == token_hash(old)))


@router.post("/register", status_code=201)
def register(body: NewAccount, request: Request, response: Response, session: DB = Depends(db),
             cfg: Settings = Depends(settings), sign: Signer = Depends(signer)):
    if body.password.lower() == body.username:
        raise HTTPException(422, "password_is_username")
    scope, blocked = _throttled(session, sign, cfg, "register", _client(request))
    if blocked:
        raise HTTPException(429, "too_many_attempts")
    _count(session, scope)
    session.commit()
    user = User(username=body.username, password_hash=hash_password(body.password))
    session.add(user)
    try:
        session.flush()
    except IntegrityError:
        session.rollback()
        raise HTTPException(409, "username_taken") from None
    set_owner(session, user.id)
    session.add(Patient(owner_id=user.id))
    _end_old_session(session, request)
    result = _start_session(session, response, cfg, sign, user)
    audit(session, request, "register", user.id)
    session.commit()
    return result


@router.post("/login")
def login(body: Credentials, request: Request, response: Response, session: DB = Depends(db),
          cfg: Settings = Depends(settings), sign: Signer = Depends(signer)):
    user_scope, user_blocked = _throttled(session, sign, cfg, "user", body.username)
    ip_scope, ip_blocked = _throttled(session, sign, cfg, "ip", _client(request))
    if user_blocked or ip_blocked:
        raise HTTPException(429, "too_many_attempts")
    user = session.execute(select(User).where(User.username == body.username)).scalar_one_or_none()
    if not verify_password(user.password_hash if user else None, body.password):
        _count(session, user_scope)
        _count(session, ip_scope)
        audit(session, request, "login_failed", user.id if user else None)
        session.commit()
        raise HTTPException(401, "invalid_credentials")
    if needs_rehash(user.password_hash):
        user.password_hash = hash_password(body.password)
    _end_old_session(session, request)
    session.execute(delete(Session).where(Session.expires_at <= datetime.now(UTC)))
    result = _start_session(session, response, cfg, sign, user)
    audit(session, request, "login", user.id)
    session.commit()
    return result


@router.get("/me")
def me(auth: Auth = Depends(current), sign: Signer = Depends(signer)):
    return {"user": account(auth.user), "csrf": csrf_for(sign, auth.token)}


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, auth: Auth = Depends(writer), session: DB = Depends(db)):
    session.execute(delete(Session).where(Session.token_hash == token_hash(auth.token)))
    audit(session, request, "logout", auth.user.id)
    session.commit()
    response.delete_cookie(COOKIE, path="/api")
