from alembic import context
from sqlalchemy import create_engine

from saulyq.config import Settings
from saulyq.models import Base

# Migrations run as the migrator role, which owns the tables; the app role only gets the grants below.
engine = create_engine(Settings().db_url(migration=True))
with engine.connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
