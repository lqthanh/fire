#!/bin/bash
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "postgres" <<-EOSQL
    CREATE USER keycloak WITH PASSWORD '$KEYCLOAK_DB_PASSWORD';
    CREATE DATABASE keycloak OWNER keycloak;

    CREATE USER fire_app WITH PASSWORD '$FIRE_DB_PASSWORD';
    CREATE DATABASE fire OWNER fire_app;
EOSQL
