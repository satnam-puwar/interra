#!/bin/bash

# Database Management Script for Proximity Notification Service
# This script provides commands to manage the PostgreSQL database

set -e

# Configuration
PG_CONNECTION_STRING="${PG_CONNECTION_STRING:-postgresql://local-admin:local-dev@localhost:5433/proximity}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Helper functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Docker command configuration - configurable via DOCKER_CMD environment variable
if [[ -n "$DOCKER_CMD" ]]; then
    # Use provided DOCKER_CMD if set
    DOCKER_CMD="$DOCKER_CMD"
else
    # Fall back to resolving docker from PATH
    DOCKER_CMD="$(command -v docker)"
fi

# Validate Docker command is available
if [[ -z "$DOCKER_CMD" ]]; then
    log_error "Docker command not found. Please install Docker or set DOCKER_CMD environment variable."
    log_info "Example: export DOCKER_CMD=/path/to/docker"
    exit 1
fi

# Verify Docker command is executable
if ! command -v "$DOCKER_CMD" >/dev/null 2>&1; then
    log_error "Docker command not found or not executable: $DOCKER_CMD"
    exit 1
fi
DOCKER_CMD="$(command -v "$DOCKER_CMD")"

# Check if PostgreSQL is available
check_postgres() {
    if ! "$DOCKER_CMD" ps | grep -q "horizon-platform-dev-pg-1"; then
        log_error "PostgreSQL container (horizon-platform-dev-pg-1) is not running"
        log_info "Start the database with: docker compose --profile db up -d"
        exit 1
    fi
}

# Test database connection
test_connection() {
    log_info "Testing database connection..."
    if "$DOCKER_CMD" exec horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "SELECT 1;" > /dev/null 2>&1; then
        log_success "Database connection successful"
        return 0
    else
        log_error "Failed to connect to database"
        return 1
    fi
}

# Run database migrations
migrate() {
    log_info "Running database migrations..."

    local migration_file="$PROJECT_ROOT/database/migrations/V20251011.01__create_proximity_schema.sql"

    if [[ ! -f "$migration_file" ]]; then
        log_error "Migration file not found: $migration_file"
        exit 1
    fi

    "$DOCKER_CMD" exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity < "$migration_file"
    log_success "Database migrations completed"
}

# Seed database with sample data
seed() {
    log_info "Seeding database with sample data..."

    local seed_file="$PROJECT_ROOT/database/seed/01_proximity_sample_data.sql"

    if [[ ! -f "$seed_file" ]]; then
        log_error "Seed file not found: $seed_file"
        exit 1
    fi

    "$DOCKER_CMD" exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity < "$seed_file"
    log_success "Database seeded with sample data"
}

# Clean up sample data
cleanup() {
    log_warning "Cleaning up sample data..."

    "$DOCKER_CMD" exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity << EOF
-- Clean up sample data
DELETE FROM proximity.reverse_geofence_index 
WHERE incident_id IN (
    '550e8400-e29b-41d4-a716-446655440001',
    '550e8400-e29b-41d4-a716-446655440002',
    '550e8400-e29b-41d4-a716-446655440003',
    '550e8400-e29b-41d4-a716-446655440004'
);
DELETE FROM proximity.locations_of_interest 
WHERE loi_id IN (
    '650e8400-e29b-41d4-a716-446655440001',
    '650e8400-e29b-41d4-a716-446655440002',
    '650e8400-e29b-41d4-a716-446655440004',
    '650e8400-e29b-41d4-a716-446655440006',
    '650e8400-e29b-41d4-a716-446655440008'
);
DELETE FROM proximity.incidents 
WHERE incident_id IN (
    '550e8400-e29b-41d4-a716-446655440001',
    '550e8400-e29b-41d4-a716-446655440002',
    '550e8400-e29b-41d4-a716-446655440003',
    '550e8400-e29b-41d4-a716-446655440004'
);
EOF

    log_success "Sample data cleaned up"
}

# Show database status
status() {
    log_info "Database Status:"
    echo

    # Test connection
    if test_connection; then
        echo
    else
        return 1
    fi

    # Show table counts
    log_info "Table Statistics:"
    "$DOCKER_CMD" exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity << EOF
SELECT 
    'incidents' as table_name, 
    COUNT(*) as count 
FROM proximity.incidents
UNION ALL
SELECT 
    'locations_of_interest' as table_name, 
    COUNT(*) as count 
FROM proximity.locations_of_interest
UNION ALL
SELECT 
    'reverse_geofence_index' as table_name, 
    COUNT(*) as count 
FROM proximity.reverse_geofence_index
ORDER BY table_name;
EOF

    echo

    # Show active incidents
    log_info "Active Incidents:"
    "$DOCKER_CMD" exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity << EOF
SELECT 
    incident_id,
    name,
    status,
    ST_AsText(location) as location,
    radius_meters,
    incident_creation_timestamp
FROM proximity.incidents 
WHERE status = 'active' AND (ended_at IS NULL OR ended_at > NOW())
ORDER BY incident_creation_timestamp DESC;
EOF

    echo

    # Show enabled LOIs
    log_info "Enabled Locations of Interest:"
    "$DOCKER_CMD" exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity << EOF
SELECT 
    loi_id,
    user_id,
    name,
    ST_AsText(location) as location,
    radius_meters,
    enabled,
    notification_methods
FROM proximity.locations_of_interest 
WHERE enabled = true 
ORDER BY created_at DESC;
EOF
}

# Reset database (drop and recreate)
reset() {
    log_warning "This will DROP and RECREATE the entire proximity schema!"
    read -p "Are you sure? (y/N): " -n 1 -r
    echo

    if [[ $REPLY =~ ^[Yy]$ ]]; then
        log_info "Resetting database..."

        "$DOCKER_CMD" exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity << EOF
-- Drop schema if exists
DROP SCHEMA IF EXISTS proximity CASCADE;
-- Recreate schema
CREATE SCHEMA proximity;
EOF

        log_success "Database reset completed"
        log_info "Run 'migrate' and 'seed' commands to set up the database"
    else
        log_info "Reset cancelled"
    fi
}

# Show help
help() {
    echo "Database Management Script for Proximity Notification Service"
    echo
    echo "Usage: $0 <command>"
    echo
    echo "Commands:"
    echo "  migrate     Run database migrations"
    echo "  seed        Seed database with sample data"
    echo "  cleanup     Clean up sample data"
    echo "  status      Show database status and statistics"
    echo "  reset       Drop and recreate the proximity schema"
    echo "  test        Test database connection"
    echo "  help        Show this help message"
    echo
    echo "Environment Variables:"
    echo "  PG_CONNECTION_STRING    PostgreSQL connection string"
    echo "                          Default: postgresql://local-admin:local-dev@localhost:5433/proximity"
    echo "  DOCKER_CMD              Docker command path (optional)"
    echo "                          Default: resolved from PATH using 'command -v docker'"
    echo
    echo "Examples:"
    echo "  $0 migrate              # Run migrations"
    echo "  $0 seed                 # Add sample data"
    echo "  $0 status               # Show database status"
    echo "  $0 reset                # Reset database"
}

# Main script logic
main() {
    check_postgres

    case "${1:-help}" in
        migrate)
            migrate
            ;;
        seed)
            seed
            ;;
        cleanup)
            cleanup
            ;;
        status)
            status
            ;;
        reset)
            reset
            ;;
        test)
            test_connection
            ;;
        help|--help|-h)
            help
            ;;
        *)
            log_error "Unknown command: $1"
            echo
            help
            exit 1
            ;;
    esac
}

# Run main function with all arguments
main "$@"