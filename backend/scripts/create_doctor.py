"""Creates a doctor account (doctors never sign up themselves) and prints its one-time password.

Needs the SSH tunnel (`make tunnel`). Run: `make doctor login=ruslan.tolegenov name="Руслан Толегенов" specialty=Терапевт`,
or from backend/:
    SAULYQ_SECRETS_DIR=.secrets SAULYQ_DB_PORT=15432 .venv/bin/python scripts/create_doctor.py LOGIN "Full Name" [Specialty]

The password is shown once and stored only as an Argon2id hash. Running it again for an existing login changes nothing.
"""
import secrets
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select  # noqa: E402
from sqlalchemy.exc import OperationalError  # noqa: E402

from saulyq.config import Settings  # noqa: E402
from saulyq.database import session_factory  # noqa: E402
from saulyq.models import User  # noqa: E402
from saulyq.routes.auth import USERNAME  # noqa: E402
from saulyq.security import hash_password  # noqa: E402


def main() -> None:
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    login, name = sys.argv[1].strip().lower(), sys.argv[2].strip()
    specialty = sys.argv[3].strip() if len(sys.argv) > 3 else ""
    if not USERNAME.fullmatch(login):
        sys.exit("Логин: 3–40 символов, латиница, цифры, . _ -")
    if not 3 <= len(name) <= 120 or len(specialty) > 120:
        sys.exit("Имя: 3–120 символов; специальность: до 120.")
    password = secrets.token_urlsafe(12)  # about 16 characters
    try:
        with session_factory(Settings())() as session:
            if session.execute(select(User).where(User.username == login)).scalar_one_or_none():
                sys.exit(f"Логин {login} уже занят. Ничего не изменено.")
            session.add(User(username=login, password_hash=hash_password(password), role="doctor",
                             full_name=name, specialty=specialty or None))
            session.commit()
    except OperationalError:
        sys.exit("Нет связи с базой. Откройте туннель: make tunnel")
    print(f"Врач создан: {name}{f' ({specialty})' if specialty else ''}\nЛогин:  {login}\nПароль: {password}\n"
          "Пароль показан один раз — передайте его врачу лично.")


if __name__ == "__main__":
    main()
