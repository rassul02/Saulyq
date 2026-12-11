import uuid
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, datetime

from fastapi import Depends, Header, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session as DB

from .config import Settings
from .crypto import DataCipher
from .models import AuditEvent, Session, User
from .security import Signer, token_hash

COOKIE = "saulyq_session"
CSRF_HEADER = "X-CSRF-Token"


def settings(request: Request) -> Settings:
    return request.app.state.settings


def signer(request: Request) -> Signer:
    return request.app.state.signer


def cipher(request: Request) -> DataCipher:
    return request.app.state.cipher


def db(request: Request) -> Iterator[DB]:
    with request.app.state.sessions() as session:
        yield session


@dataclass
class Auth:
    user: User
    token: str


def csrf_for(sign: Signer, token: str) -> str:
    # Derived from the session token, so it needs no storage and dies with the session.
    return sign.sign("csrf", token)


def current(request: Request, session: DB = Depends(db)) -> Auth:
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(401, "not_authenticated")
    row = session.execute(
        select(User).join(Session, Session.user_id == User.id)
        .where(Session.token_hash == token_hash(token), Session.expires_at > datetime.now(UTC))
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(401, "not_authenticated")
    return Auth(row, token)


def writer(auth: Auth = Depends(current), sign: Signer = Depends(signer), csrf: str | None = Header(None, alias=CSRF_HEADER)) -> Auth:
    """Any change needs the CSRF token, which a page on another site cannot read."""
    if not csrf or not sign.verify("csrf", auth.token, csrf):
        raise HTTPException(403, "csrf")
    return auth


def audit(session: DB, request: Request, action: str, user_id: uuid.UUID | None) -> None:
    session.add(AuditEvent(user_id=user_id, action=action, request_id=request.state.request_id))
