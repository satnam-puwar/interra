#!/bin/sh

# Create databases if they do not exist
set -eu
trap 'rc=$?; if [ "$rc" -ne 0 ]; then echo "Error: Script failed with exit code $rc." >&2; fi' EXIT

# POSIX-compliant required environment variable check
REQUIRED_VARS="PG_DATABASES PG_HOST POSTGRES_USER PGPASSWORD"
for var in $REQUIRED_VARS; do
    value=$(eval "printf '%s' \"\${$var-}\"")
    if [ -z "$value" ]; then
        echo "Error: Environment variable $var is not set." >&2
        exit 1
    fi
done

# Loop over the database list (comma-separated, POSIX)
OLD_IFS=$IFS
IFS=','
set -- $PG_DATABASES
IFS=$OLD_IFS
for db; do
    db=$(echo "$db" | xargs) # trim whitespace

    # Only allow safe database names (alphanumeric, underscore, dash)
    case "$db" in
    *[!a-zA-Z0-9_-]*|'') 
        echo "Invalid database name: $db" >&2
        exit 1
        ;;
    esac

    echo "Checking for database '$db' on '$PG_HOST'"
    # Use psql variable for safe quoting, and check psql status
    if PGPASSWORD="$PGPASSWORD" psql -h "$PG_HOST" -U "$POSTGRES_USER" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$db'" > /tmp/db_check 2>/tmp/db_check_err; then
        if grep -q 1 /tmp/db_check; then
            echo "Database '$db' already exists on '$PG_HOST'"
            continue
        fi
    else
        echo "Error: Failed to check database '$db' existence on '$PG_HOST':" >&2
        cat /tmp/db_check_err >&2
        exit 1
    fi
    echo "Creating database $db on '$PG_HOST'"
    if ! PGPASSWORD="$PGPASSWORD" psql -h "$PG_HOST" -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$db\""; then
        echo "Error: Failed to create database '$db' on '$PG_HOST'" >&2
        exit 1
    fi
    echo "Created."
done