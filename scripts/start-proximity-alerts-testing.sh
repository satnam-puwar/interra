#!/bin/bash

# Proximity Alerts Local Testing Setup Script
# This script starts all required services for testing the Static Incident Perimeter Check

set -e

echo "🚀 Starting Proximity Alerts Local Testing Environment"
echo "=================================================="

# Check if we're in the right directory
if [ ! -f "docker-compose.yml" ]; then
    echo "❌ Error: Please run this script from the project root directory"
    echo "   Current directory: $(pwd)"
    echo "   Expected: /Users/lovishmahajan/projects/horizon-platform"
    exit 1
fi

echo "📦 Starting PostgreSQL and creating databases..."
docker compose --profile migrations up -d dev-pg-1 dev-pg-1-create-databases

echo "⏳ Waiting for PostgreSQL to be ready..."
sleep 5

echo "📦 Starting Redis..."
docker compose --profile proximity-alerts up -d dev-redis-1

echo "⏳ Waiting for Redis to be ready..."
sleep 3

echo "🗄️ Running proximity-alerts database migrations..."
docker compose --profile migrations up --build proximity-alerts-migrate

echo "✅ All services are ready!"
echo ""
echo "🔍 Service Status:"
echo "=================="
echo "PostgreSQL: $(docker ps --filter name=horizon-platform-dev-pg-1 --format 'table {{.Status}}' | tail -n +2)"
echo "Redis: $(docker ps --filter name=horizon-platform-dev-redis-1 --format 'table {{.Status}}' | tail -n +2)"
echo ""
echo "🌐 Service URLs:"
echo "================"
echo "PostgreSQL: localhost:5433"
echo "Redis: localhost:6379"
echo ""
echo "📋 Next Steps:"
echo "=============="
echo "1. Configure your local.settings.json in services/proximity-alerts/adapters/azure-functions/af2-location-processor/"
echo "2. Start Azure Functions: cd services/proximity-alerts/adapters/azure-functions/af2-location-processor && func start --port 7072"
echo "3. Run tests: node test-scenarios.js"
echo ""
echo "🔧 Useful Commands:"
echo "==================="
echo "Connect to PostgreSQL: docker exec -it horizon-platform-dev-pg-1 psql -U local-admin -d proximity"
echo "Connect to Redis: docker exec -it horizon-platform-dev-redis-1 redis-cli"
echo "Check logs: docker logs horizon-platform-dev-pg-1"
echo "Stop services: docker compose --profile proximity-alerts down"
echo ""
echo "✨ Ready for testing!"
