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
