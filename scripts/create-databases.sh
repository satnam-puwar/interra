#!/bin/bash

# Create databases if they do not exist
set -e

# Verify required environment variables
required=(PG_DATABASES PG_HOST POSTGRES_USER)
for var in "${required[@]}"; do
    if [[ -z "${!var}" ]]; then
    echo "Error: Environment variable $var is not set." >&2
    exit 1
    fi
done

# loop over the database list and create the database if it does not exist
IFS=',' read -ra DBS <<< "$PG_DATABASES"
for PG_DATABASE in "${DBS[@]}"; do
    PG_DATABASE=$(echo "$PG_DATABASE" | xargs) # trim whitespace
    echo "Checking for database '$PG_DATABASE' on '$PG_HOST'"
    if psql -h "$PG_HOST" -U "$POSTGRES_USER" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$PG_DATABASE'" | grep -q 1; then
    echo "Database '$PG_DATABASE' already exists on '$PG_HOST'"
    else
    echo "Creating database $PG_DATABASE on '$PG_HOST'"
    psql -h "$PG_HOST" -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$PG_DATABASE\""
    echo "Created."
    fi
done