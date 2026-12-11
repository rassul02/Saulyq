# Backend — API аккаунтов и хранения

FastAPI + PostgreSQL. Даёт веб-приложению аккаунты (логин и пароль) и серверное хранение дневника и семейного древа.

**Это версия для разработки и тестов.** `config.py` запускается только с `SAULYQ_ENVIRONMENT=local|test` и только для адресов `localhost` / `127.0.0.1`. До реальных пациентов нужны пункты из [SECURITY.md](../SECURITY.md#до-работы-с-реальными-пациентами).

## Что есть

| Часть | Как сделано |
|---|---|
| Пароли | Argon2id (`argon2-cffi`), минимум 10 символов; хеш обновляется при входе, если параметры устарели |
| Сессии | Случайный токен в cookie `saulyq_session` (`HttpOnly`, `SameSite=Lax`, `Path=/api`); в БД только SHA-256 токена; срок — `SAULYQ_SESSION_HOURS` |
| CSRF | Любое изменение требует заголовок `X-CSRF-Token` = HMAC от токена сессии; чужой `Origin` отклоняется |
| Подбор пароля | 10 неудачных входов на логин и 50 на адрес за 15 минут; в таблице только HMAC от логина и адреса |
| Данные | Дневник и древо — один документ на пользователя, AES-256-GCM с контекстом `patient:<id>`; версия (`revision`) защищает от перезаписи из устаревшей вкладки |
| Доступ к строкам | Row-level security PostgreSQL: роль приложения видит строку `patients` только своего пользователя |
| Роли БД | `saulyq_migrator` владеет схемой; `saulyq_app` получает только нужные права, журнал аудита — только на запись |
| Аудит | Действие, пользователь, время, request id. Без медицинских текстов, введённых логинов и IP |

## API

| Метод | Путь | Что делает |
|---|---|---|
| `POST` | `/api/auth/register` | `{username, password}` → аккаунт, сессия, `{user, csrf}` |
| `POST` | `/api/auth/login` | То же для существующего аккаунта |
| `GET` | `/api/auth/me` | Текущий пользователь и CSRF-токен, иначе `401` |
| `POST` | `/api/auth/logout` | Завершает сессию |
| `GET` | `/api/state` | `{revision, updatedAt, data}`; `data` — `{diary, family}` или `null` |
| `PUT` | `/api/state` | `{revision, data}` → новая `revision`; `409`, если данные уже изменились |
| `DELETE` | `/api/state` | Удаляет записи аккаунта (аккаунт остаётся) |
| `GET` | `/api/doctors` | Пациент: список врачей `{id, fullName, specialty}` |
| `GET` / `PUT` / `DELETE` | `/api/care` | Пациент: лечащий врач; `PUT {doctorId}` — выбрать или сменить, `DELETE` — отказаться |
| `GET` | `/api/labs` | Пациент: свои анализы `{id, takenOn, values, note, doctor, …}` |
| `GET` | `/api/doctor/patients` | Врач: пациенты, выбравшие его |
| `GET` / `POST` | `/api/doctor/patients/{id}/labs` | Врач: анализы пациента; `POST {takenOn, values, note}` — внести биохимию |
| `DELETE` | `/api/doctor/labs/{id}` | Врач: удалить свой анализ (если внесён с ошибкой) |

**Врачи и анализы.** Учётные записи врачей создаёт администратор: `make doctor login=ruslan.tolegenov name="Руслан Толегенов" specialty=Терапевт` — пароль генерируется и показывается один раз. Зарегистрироваться врачом нельзя. Пациент сам выбирает одного лечащего врача; это и есть его согласие. Врач видит логин пациента и его анализы, но не дневник и не семейное древо. Сменив или убрав врача, пациент закрывает ему доступ; внесённые анализы остаются у пациента. Значения и комментарий врача хранятся зашифрованными (AES-256-GCM, контекст `saulyq:lab:{id}:{patient}`); кто что видит, проверяет и API, и row-level security (миграция `0002`). Показатели и допустимые границы — `ANALYTES` в `saulyq/routes/care.py`; названия, единицы и нормы — `src/labs/analytes.ts`.

## Запуск для разработки

База живёт на отдельной машине (у нас — Windows-компьютер с Docker Desktop, SSH-алиас `home`) и слушает только её loopback. С Mac к ней ходим через SSH-туннель.

```sh
cd backend
python3.12 -m venv .venv && .venv/bin/pip install -r requirements-dev.in
.venv/bin/python scripts/make_secrets.py          # backend/.secrets, права 600; не перезаписывает
```

На машине с базой нужны `deploy/db/` и три файла паролей: `postgres_password`, `migrator_password`, `app_password` в `deploy/db/.secrets/`. На Linux PostgreSQL в контейнере работает от другого пользователя, поэтому ему нужен доступ на чтение этих трёх файлов (`chmod 644`). Сами файлы при этом держите в папке, закрытой для других пользователей машины. Затем там:

```sh
docker compose up -d --wait                       # из папки с compose.yaml; порт 127.0.0.1:55432 (SAULYQ_DB_HOST_PORT)
```

На своём компьютере:

```sh
make tunnel      # ssh -N -L 15432:127.0.0.1:55432 home — держать открытым
make migrate     # alembic upgrade head
make api         # uvicorn на 127.0.0.1:8000
npm run dev      # Vite проксирует /api на 127.0.0.1:8000
```

`make users` — список аккаунтов (логин, роль, регистрация, последний вход, есть ли записи); `make users q=ali` — поиск по части логина. Пароли и записи не показываются.

`make test-api` — тесты на базе `saulyq_test` (её создаёт `deploy/db/init/01-roles.sh`). В CI те же тесты идут против PostgreSQL в контейнере.

## Публичная ссылка для своих (preview)

Временная ссылка через HTTPS-туннель (Cloudflare quick tunnel) для теста на вымышленных данных. Это не рабочее развёртывание: бэкапов нет, сервер живёт, пока включён компьютер.

```sh
npm run build
cloudflared tunnel --url http://127.0.0.1:8001     # запомнить адрес https://…trycloudflare.com
cd backend && SAULYQ_ENVIRONMENT=preview SAULYQ_COOKIE_SECURE=true \
  SAULYQ_ALLOWED_ORIGINS=https://…trycloudflare.com SAULYQ_STATIC_DIR=../dist \
  SAULYQ_SECRETS_DIR=.secrets SAULYQ_DB_PORT=15432 \
  .venv/bin/uvicorn saulyq.main:create_app --factory --host 127.0.0.1 --port 8001 \
  --proxy-headers --forwarded-allow-ips 127.0.0.1
```

`preview` принимает только `https://`-адреса и требует `Secure`-cookie. Один процесс отдаёт и сайт, и `/api` с теми же заголовками, что nginx (CSP и др.). `--proxy-headers` нужен, чтобы ограничение попыток входа считало настоящий адрес посетителя, а не `127.0.0.1` туннеля.

**Пароль на весь сайт.** Чтобы без общего пароля не загружалось ничего, даже страница и JavaScript, положите пароль в `.secrets/site_password` (права 0600) и добавьте `SAULYQ_SITE_GATE=true`. Посетитель сначала видит форму пароля, после верного пароля получает подписанную cookie `saulyq_gate` на 30 дней, а дальше входит в аккаунт как обычно. Попытки ограничены: 20 неудачных с одного адреса за 15 минут. Если сменить пароль и перезапустить сервер, все выданные cookie перестанут действовать. Открытым остаётся только `/api/health`. Код в `saulyq/gate.py`.

**Ключ `data_keys` нельзя терять:** без него записи в базе не расшифровать. Резервное копирование ключей и базы пока не настроено.
