import json
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlparse

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL

LOOPBACK = {"localhost", "127.0.0.1", "testserver"}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SAULYQ_", extra="ignore")

    environment: str = "local"
    db_host: str = "127.0.0.1"
    db_port: int = 5432
    db_name: str = "saulyq"
    db_user: str = "saulyq_app"
    db_migrator: str = "saulyq_migrator"
    # One file per secret, created by scripts/make_secrets.py; never in Git or in images.
    secrets_dir: str = "/run/secrets"
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8080,http://127.0.0.1:8080"
    cookie_secure: bool = False
    session_hours: int = 12
    rate_limit_enabled: bool = True
    docs_enabled: bool = False

    def secret_path(self, name: str) -> Path:
        return Path(self.secrets_dir) / name

    def secret(self, name: str) -> str:
        return self.secret_path(name).read_text().strip()

    @property
    def origins(self) -> set[str]:
        return {s.strip().rstrip("/") for s in self.allowed_origins.split(",") if s.strip()}

    @property
    def hosts(self) -> list[str]:
        return sorted({urlparse(s).hostname for s in self.origins} | {"api", "testserver"})

    def validate_runtime(self) -> None:
        if self.environment not in {"local", "test"}:
            raise ValueError("This distribution supports local/test only; public deployment requires a separate review.")
        if not self.origins or any(urlparse(o).hostname not in LOOPBACK for o in self.origins):
            raise ValueError("Local configuration only accepts loopback origins.")
        for name in ["app_password", "data_keys", "hmac_key"]:
            if not self.secret_path(name).is_file():
                raise ValueError(f"Required secret file {name} is missing. Run scripts/make_secrets.py.")
        json.loads(self.secret("data_keys"))

    def db_url(self, *, migration: bool = False) -> URL:
        user, secret = (self.db_migrator, "migrator_password") if migration else (self.db_user, "app_password")
        return URL.create("postgresql+psycopg", username=user, password=self.secret(secret),
                          host=self.db_host, port=self.db_port, database=self.db_name)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.validate_runtime()
    return settings
