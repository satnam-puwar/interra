#!/bin/bash

# Test script for warehouse API endpoints
# Usage: ./test-warehouse-api.sh [JWT_TOKEN]

BASE_URL="http://localhost:3010"
JWT_TOKEN="${1:-}"
TENANT_ID="67498291-cd19-4d59-a9a9-826c467812de"

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "======================================"
echo "ETL Service - Warehouse API Tests"
echo "======================================"
echo ""

# Test 1: Health Check (no auth required)
echo -e "${YELLOW}Test 1: Health Check${NC}"
response=$(curl -s -w "\n%{http_code}" "$BASE_URL/health")
http_code=$(echo "$response" | tail -n1)
# Use sed to drop the last line (portable on macOS/Linux)
body=$(echo "$response" | sed '$d')

if [ "$http_code" = "200" ]; then
    echo -e "${GREEN}✓ Health check passed${NC}"
    echo "$body" | jq .
else
    echo -e "${RED}✗ Health check failed (HTTP $http_code)${NC}"
    echo "$body"
fi
echo ""

# Check if JWT token is provided
if [ -z "$JWT_TOKEN" ]; then
    echo -e "${RED}No JWT token provided. Skipping authenticated tests.${NC}"
    echo "Usage: $0 <JWT_TOKEN>"
    echo ""
    echo "To generate a token, run:"
    echo "  pnpm generateToken"
    exit 0
fi

# Test 2: Get Warehouse Incidents (empty)
echo -e "${YELLOW}Test 2: Get Warehouse Incidents${NC}"
response=$(curl -s -w "\n%{http_code}" \
    -H "Authorization: Bearer $JWT_TOKEN" \
    -H "x-tenant-id: $TENANT_ID" \
    "$BASE_URL/warehouse/incidents?limit=10")
http_code=$(echo "$response" | tail -n1)
body=$(echo "$response" | sed '$d')

if [ "$http_code" = "200" ]; then
    echo -e "${GREEN}✓ Get incidents passed${NC}"
    echo "$body" | jq .
else
    echo -e "${RED}✗ Get incidents failed (HTTP $http_code)${NC}"
    echo "$body" | jq . 2>/dev/null || echo "$body"
fi
echo ""

# Test 3: Get Warehouse Attachments (empty)
echo -e "${YELLOW}Test 3: Get Warehouse Attachments${NC}"
response=$(curl -s -w "\n%{http_code}" \
    -H "Authorization: Bearer $JWT_TOKEN" \
    -H "x-tenant-id: $TENANT_ID" \
    "$BASE_URL/warehouse/attachments?limit=10")
http_code=$(echo "$response" | tail -n1)
body=$(echo "$response" | sed '$d')

if [ "$http_code" = "200" ]; then
    echo -e "${GREEN}✓ Get attachments passed${NC}"
    echo "$body" | jq .
else
    echo -e "${RED}✗ Get attachments failed (HTTP $http_code)${NC}"
    echo "$body" | jq . 2>/dev/null || echo "$body"
fi
echo ""

# Test 4: Get Workflows (existing test)
echo -e "${YELLOW}Test 4: Get Workflows${NC}"
response=$(curl -s -w "\n%{http_code}" \
    -H "Authorization: Bearer $JWT_TOKEN" \
    -H "x-tenant-id: $TENANT_ID" \
    "$BASE_URL/workflows?page=1&limit=10")
http_code=$(echo "$response" | tail -n1)
body=$(echo "$response" | sed '$d')

if [ "$http_code" = "200" ]; then
    echo -e "${GREEN}✓ Get workflows passed${NC}"
    echo "$body" | jq .
else
    echo -e "${RED}✗ Get workflows failed (HTTP $http_code)${NC}"
    echo "$body" | jq . 2>/dev/null || echo "$body"
fi
echo ""

echo "======================================"
echo "Tests Complete"
echo "======================================"
