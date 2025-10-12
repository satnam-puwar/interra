#!/bin/bash

# Test Runner Script for Proximity Notification Service
# This script provides commands to run different types of tests

set -e

# Configuration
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

# Check if Node.js is available
check_node() {
    if ! command -v node &> /dev/null; then
        log_error "Node.js is not installed or not in PATH"
        exit 1
    fi
}

# Check if npm is available
check_npm() {
    if ! command -v npm &> /dev/null; then
        log_error "npm is not installed or not in PATH"
        exit 1
    fi
}

# Run unit tests
run_unit_tests() {
    log_info "Running unit tests..."

    cd "$PROJECT_ROOT"

    if [[ ! -f "package.json" ]]; then
        log_error "package.json not found. Are you in the project root?"
        exit 1
    fi

    # Install dependencies if node_modules doesn't exist
    if [[ ! -d "node_modules" ]]; then
        log_info "Installing dependencies..."
        npm install
    fi

    # Run unit tests
    npm test
    log_success "Unit tests completed"
}

# Run integration tests
run_integration_tests() {
    log_info "Running integration tests..."

    cd "$PROJECT_ROOT"

    if [[ ! -f "package.json" ]]; then
        log_error "package.json not found. Are you in the project root?"
        exit 1
    fi

    # Install dependencies if node_modules doesn't exist
    if [[ ! -d "node_modules" ]]; then
        log_info "Installing dependencies..."
        npm install
    fi

    # Check if database is available
    if ! "$SCRIPT_DIR/db-manage.sh" test; then
        log_error "Database is not available. Please ensure PostgreSQL is running and configured."
        exit 1
    fi

    # Run integration tests
    node tests/integration/proximity-integration-tests.js
    log_success "Integration tests completed"
}

# Run static LOI tests
run_static_loi_tests() {
    log_info "Running static LOI entry check tests..."

    cd "$PROJECT_ROOT"

    if [[ ! -f "package.json" ]]; then
        log_error "package.json not found. Are you in the project root?"
        exit 1
    fi

    # Install dependencies if node_modules doesn't exist
    if [[ ! -d "node_modules" ]]; then
        log_info "Installing dependencies..."
        npm install
    fi

    # Check if database is available
    if ! "$SCRIPT_DIR/db-manage.sh" test; then
        log_error "Database is not available. Please ensure PostgreSQL is running and configured."
        exit 1
    fi

    # Run static LOI tests
    node tests/integration/test-static-loi-entry-check.js
    log_success "Static LOI tests completed"
}

# Run significant movement tests
run_movement_tests() {
    log_info "Running significant movement check tests..."

    cd "$PROJECT_ROOT"

    if [[ ! -f "package.json" ]]; then
        log_error "package.json not found. Are you in the project root?"
        exit 1
    fi

    # Install dependencies if node_modules doesn't exist
    if [[ ! -d "node_modules" ]]; then
        log_info "Installing dependencies..."
        npm install
    fi

    # Check if database is available
    if ! "$SCRIPT_DIR/db-manage.sh" test; then
        log_error "Database is not available. Please ensure PostgreSQL is running and configured."
        exit 1
    fi

    # Run movement tests
    node tests/integration/test-significant-movement-check.js
    log_success "Movement tests completed"
}

# Run event ingestion tests
run_event_tests() {
    log_info "Running event ingestion tests..."

    cd "$PROJECT_ROOT"

    if [[ ! -f "package.json" ]]; then
        log_error "package.json not found. Are you in the project root?"
        exit 1
    fi

    # Install dependencies if node_modules doesn't exist
    if [[ ! -d "node_modules" ]]; then
        log_info "Installing dependencies..."
        npm install
    fi

    # Check if database is available
    if ! "$SCRIPT_DIR/db-manage.sh" test; then
        log_error "Database is not available. Please ensure PostgreSQL is running and configured."
        exit 1
    fi

    # Run event ingestion tests
    node tests/integration/test-event-ingestion-user-state.js
    log_success "Event ingestion tests completed"
}

# Run all tests
run_all_tests() {
    log_info "Running all tests..."

    # Run unit tests first
    run_unit_tests
    echo

    # Run integration tests
    run_integration_tests
    echo

    # Run specific integration tests
    run_static_loi_tests
    echo

    run_movement_tests
    echo

    run_event_tests
    echo

    log_success "All tests completed successfully!"
}

# Run tests with coverage
run_coverage() {
    log_info "Running tests with coverage..."

    cd "$PROJECT_ROOT"

    if [[ ! -f "package.json" ]]; then
        log_error "package.json not found. Are you in the project root?"
        exit 1
    fi

    # Install dependencies if node_modules doesn't exist
    if [[ ! -d "node_modules" ]]; then
        log_info "Installing dependencies..."
        npm install
    fi

    # Run tests with coverage
    npm run test:coverage
    log_success "Coverage report generated"
}

# Setup test environment
setup_test_env() {
    log_info "Setting up test environment..."

    # Check if database is available
    if ! "$SCRIPT_DIR/db-manage.sh" test; then
        log_error "Database is not available. Please ensure PostgreSQL is running and configured."
        exit 1
    fi

    # Run migrations
    "$SCRIPT_DIR/db-manage.sh" migrate

    # Seed with test data
    "$SCRIPT_DIR/db-manage.sh" seed

    log_success "Test environment setup completed"
}

# Clean up test environment
cleanup_test_env() {
    log_warning "Cleaning up test environment..."

    # Clean up test data
    "$SCRIPT_DIR/db-manage.sh" cleanup

    log_success "Test environment cleaned up"
}

# Show test status
show_status() {
    log_info "Test Environment Status:"
    echo

    # Check database status
    "$SCRIPT_DIR/db-manage.sh" status
    echo

    # Check if test files exist
    log_info "Test Files:"
    local test_files=(
        "tests/unit/validators.test.ts"
        "tests/integration/proximity-integration-tests.js"
        "tests/integration/test-static-loi-entry-check.js"
        "tests/integration/test-significant-movement-check.js"
        "tests/integration/test-event-ingestion-user-state.js"
    )

    for file in "${test_files[@]}"; do
        if [[ -f "$PROJECT_ROOT/$file" ]]; then
            echo -e "  ✅ $file"
        else
            echo -e "  ❌ $file (missing)"
        fi
    done
}

# Show help
help() {
    echo "Test Runner Script for Proximity Notification Service"
    echo
    echo "Usage: $0 <command>"
    echo
    echo "Commands:"
    echo "  unit            Run unit tests"
    echo "  integration     Run integration tests"
    echo "  static-loi      Run static LOI entry check tests"
    echo "  movement        Run significant movement check tests"
    echo "  event           Run event ingestion tests"
    echo "  all             Run all tests"
    echo "  coverage        Run tests with coverage report"
    echo "  setup           Setup test environment (migrate + seed)"
    echo "  cleanup         Clean up test environment"
    echo "  status          Show test environment status"
    echo "  help            Show this help message"
    echo
    echo "Examples:"
    echo "  $0 setup        # Setup test environment"
    echo "  $0 unit         # Run unit tests"
    echo "  $0 integration  # Run integration tests"
    echo "  $0 all          # Run all tests"
    echo "  $0 coverage     # Generate coverage report"
    echo "  $0 cleanup      # Clean up test data"
}

# Main script logic
main() {
    check_node
    check_npm

    case "${1:-help}" in
        unit)
            run_unit_tests
            ;;
        integration)
            run_integration_tests
            ;;
        static-loi)
            run_static_loi_tests
            ;;
        movement)
            run_movement_tests
            ;;
        event)
            run_event_tests
            ;;
        all)
            run_all_tests
            ;;
        coverage)
            run_coverage
            ;;
        setup)
            setup_test_env
            ;;
        cleanup)
            cleanup_test_env
            ;;
        status)
            show_status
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