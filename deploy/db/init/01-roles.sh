#!/bin/sh
# Runs once, when the data volume is empty. Roles: saulyq_migrator owns the schema; saulyq_app gets only what migrations grant.
set -eu
mig=$(cat /run/secrets/migrator_password)
app=$(cat /run/secrets/app_password)
psql -v ON_ERROR_STOP=1 -U postgres -d postgres -v mig="$mig" -v app="$app" <<'SQL'
CREATE ROLE saulyq_migrator LOGIN PASSWORD :'mig';
CREATE ROLE saulyq_app LOGIN PASSWORD :'app' NOINHERIT;
ALTER DATABASE saulyq OWNER TO saulyq_migrator;
CREATE DATABASE saulyq_test OWNER saulyq_migrator;
SQL
for db in saulyq saulyq_test; do
  psql -v ON_ERROR_STOP=1 -U postgres -d "$db" <<SQL
REVOKE ALL ON DATABASE $db FROM PUBLIC;
GRANT CONNECT ON DATABASE $db TO saulyq_migrator, saulyq_app;
ALTER SCHEMA public OWNER TO saulyq_migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO saulyq_app;
SQL
done
