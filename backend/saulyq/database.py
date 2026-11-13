from functools import lru_cache

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from .config import get_settings


@lru_cache
def engine():
    return create_engine(get_settings().db_url(), pool_pre_ping=True, hide_parameters=True, pool_size=5, max_overflow=5)


def session_factory():
    return sessionmaker(bind=engine(), expire_on_commit=False)


def get_db():
    with session_factory()() as db:
        yield db


def set_owner(db: Session, user_id) -> None:
    # Transaction-local, never connection-global: safe with connection pooling.
    db.execute(text("SELECT set_config('app.user_id', :user_id, true)"), {"user_id": str(user_id)})
