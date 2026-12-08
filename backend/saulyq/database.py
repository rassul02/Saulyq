from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from .config import Settings


def session_factory(settings: Settings) -> sessionmaker[Session]:
    """One connection pool per app, created at startup (see main.create_app)."""
    engine = create_engine(settings.db_url(), pool_pre_ping=True, hide_parameters=True, pool_size=5, max_overflow=5)
    return sessionmaker(bind=engine, expire_on_commit=False)


def set_owner(db: Session, user_id) -> None:
    # Transaction-local, never connection-global: safe with connection pooling. Call again after each commit.
    db.execute(text("SELECT set_config('app.user_id', :user_id, true)"), {"user_id": str(user_id)})
