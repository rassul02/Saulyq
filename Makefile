.PHONY: install dev check up down logs

install:
	npm ci

dev:
	npm run dev

check:
	npm run check

up:
	docker compose up --build -d --wait

down:
	docker compose down

logs:
	docker compose logs --tail=100 -f web

# Backend (see backend/README.md). The database is on another machine, reached through an SSH tunnel.
DB_HOST_ALIAS ?= home
API_ENV = cd backend && SAULYQ_SECRETS_DIR=.secrets SAULYQ_DB_PORT=15432

.PHONY: tunnel migrate api test-api users doctor

tunnel:
	ssh -N -L 15432:127.0.0.1:55432 $(DB_HOST_ALIAS)

migrate:
	$(API_ENV) .venv/bin/alembic upgrade head

api:
	$(API_ENV) .venv/bin/uvicorn saulyq.main:create_app --factory --host 127.0.0.1 --port 8000

test-api:
	cd backend && .venv/bin/ruff check . && .venv/bin/pytest -q

users:
	$(API_ENV) .venv/bin/python scripts/list_users.py $(q)

doctor:
	$(API_ENV) .venv/bin/python scripts/create_doctor.py "$(login)" "$(name)" "$(specialty)"
