"""Lists Saulyq accounts: registration, last login, active sessions and whether records are saved.

Needs the SSH tunnel (`make tunnel`). Run: `make users`, or from backend/:
    SAULYQ_SECRETS_DIR=.secrets SAULYQ_DB_PORT=15432 .venv/bin/python scripts/list_users.py [part-of-login]

Shows no password hashes and no records: those stay in the database, the records encrypted.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.exc import OperationalError  # noqa: E402

from saulyq.config import Settings  # noqa: E402

QUERY = text("""
    SELECT u.username,
           u.role,
           u.full_name,
           u.created_at,
           (SELECT max(a.created_at) FROM audit_events a WHERE a.user_id = u.id AND a.action IN ('login', 'register')) AS last_login,
           (SELECT count(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > now()) AS sessions,
           p.revision,
           p.state_ciphertext IS NOT NULL AS has_records,
           octet_length(p.state_ciphertext) AS size,
           p.updated_at
    FROM users u LEFT JOIN patients p ON p.owner_id = u.id
    WHERE u.username LIKE :pattern
    ORDER BY u.created_at
""")


def when(value) -> str:
    return value.astimezone().strftime("%d.%m.%Y %H:%M") if value else "—"


def main() -> None:
    pattern = f"%{sys.argv[1].lower()}%" if len(sys.argv) > 1 else "%"
    engine = create_engine(Settings().db_url(migration=True))  # the migrator role sees every row; the app role would not
    try:
        with engine.connect() as conn:
            rows = conn.execute(QUERY, {"pattern": pattern}).all()
    except OperationalError:
        sys.exit("Нет связи с базой. Откройте туннель: make tunnel")
    if not rows:
        print("Пользователей нет." if pattern == "%" else "Никого не найдено.")
        return
    header = ["Логин", "Роль", "Регистрация", "Последний вход", "Сессий", "Записи", "Версия", "Изменено"]
    role = lambda r: f"врач: {r.full_name}" if r.role == "doctor" else "пациент"  # noqa: E731
    table = [[r.username, role(r), when(r.created_at), when(r.last_login), str(r.sessions),
              f"да, {r.size / 1024:.1f} КБ" if r.has_records else "нет", str(r.revision or 0), when(r.updated_at)] for r in rows]
    widths = [max(len(row[i]) for row in [header, *table]) for i in range(len(header))]
    line = lambda row: "  ".join(cell.ljust(w) for cell, w in zip(row, widths, strict=True))  # noqa: E731
    print(line(header))
    print("  ".join("─" * w for w in widths))
    for row in table:
        print(line(row))
    print(f"\nВсего: {len(rows)}")


if __name__ == "__main__":
    main()
