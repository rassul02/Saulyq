import json
import os
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlparse

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SAULYQ_", extra="ignore")

    environment: str = "local"
    db_host: str = "db"
    db_port: int = 5432
    db_name: str = "saulyq"
    db_user: str = "saulyq_app"
    db_password_file: str = "/run/secrets/app_password"
    data_key_file: str = "/run/secrets/data_keys"
    rate_key_file: str = "/run/secrets/rate_key"
    allowed_origins: str = "http://localhost:8080,http://127.0.0.1:8080"
    cookie_secure: bool = False
    session_hours: int = 12
    rate_limit_enabled: bool = True
    docs_enabled: bool = False

    @property
    def origins(self) -> set[str]:
        return {s.strip().rstrip("/") for s in self.allowed_origins.split(",") if s.strip()}

    @property
    def hosts(self) -> list[str]:
        return sorted({urlparse(s).hostname for s in self.origins} | {"api", "testserver"})

    def validate_runtime(self) -> None:
        if self.environment not in {"local", "test"}:
            raise ValueError("This distribution supports local/test only; public deployment requires a separate review.")
        if not self.origins or any(urlparse(o).hostname not in {"localhost", "127.0.0.1", "testserver"} for o in self.origins):
            raise ValueError("Local configuration only accepts loopback origins.")
        for path in [self.db_password_file, self.data_key_file, self.rate_key_file]:
            if not Path(path).is_file():
                raise ValueError("Required secret file is missing. Run make setup.")
        json.loads(Path(self.data_key_file).read_text())

    def db_url(self, *, migration: bool = False) -> URL:
        user = "saulyq_migrator" if migration else self.db_user
        password_file = os.environ.get("SAULYQ_MIGRATOR_PASSWORD_FILE", "/run/secrets/migrator_password") if migration else self.db_password_file
        return URL.create("postgresql+psycopg", username=user, password=Path(password_file).read_text().strip(), host=self.db_host, port=self.db_port, database=self.db_name)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.validate_runtime()
    return settings
