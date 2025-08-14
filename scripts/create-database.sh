#!/bin/bash
# This script checks for the existence of a PostgreSQL database and creates it if it doesn't exist.
set -e

REQUIRED_VARS=("PG_DATABASE" "PG_HOST" "POSTGRES_USER")
for var in "${REQUIRED_VARS[@]}"; do
    if [[ -z "${!var}" ]]; then
        echo "Error: Environment variable $var is not set."
        exit 1
    fi
done

echo "Checking for database \"$PG_DATABASE\" on $PG_HOST..."
if psql -h $PG_HOST -U "$POSTGRES_USER" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$PG_DATABASE'" | grep -q 1; then
    echo "Database $PG_DATABASE already exists."
else
    echo "Creating database $PG_DATABASE..."
    psql -h $PG_HOST -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE $PG_DATABASE"
    echo "Created."
fi 