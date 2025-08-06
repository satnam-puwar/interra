#!/bin/bash

# Public Users Service Database Migration Script
# Run this script to set up the complete public_users database schema

# Set database connection parameters
export PGPASSWORD=password

# Database connection details
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_NAME=public_users  # or your main database name

echo "Starting Public Users Service Database Migrations..."
echo "========================================"

# Run migrations in order
echo "1. Creating public_users schema..."
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f V20250806.1__public_users_schema.sql

echo "2. Creating extensions..."
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f V20250806.2__create_extensions.sql

echo "3. Creating users table..."
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f V20250806.3__create_users_table.sql

echo "4. Creating otps table..."
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f V20250806.4__create_otps_table.sql

echo "5. Creating policies table..."
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f V20250806.5__create_policies_table.sql

echo "6. Seeding initial policies..."
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f V20250806.6__seed_initial_policies.sql

echo "7. Seeding test user..."
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f V20250806.7__seed_test_user.sql

echo "========================================"
echo "Verifying tables were created..."
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -c "\dt public_users.*"

echo "========================================"
echo "Public Users Service Migrations Complete!"
echo "Database schema is ready for use."
