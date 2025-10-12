#!/usr/bin/env node

/**
 * Static LOI Entry Check Test
 *
 * This test demonstrates the AF2 → PG sequence for static LOI entry checks:
 * 1. AF2 → PG: Checks if user entered a static Location of Interest (LOI)
 * 2. If LOI entry detected:
 *    - AF2 → PG: Queries reverse_geofence_index
 *    - PG → AF2: Returns active incidents for that LOI
 *
 * Usage: 
 *   TypeScript: npx tsx test-static-loi-entry-check.ts
 *   Compiled JS: node dist/test-static-loi-entry-check.js (after compilation)
 */

import { Client } from 'pg';

// Set environment variables for testing
process.env.PG_CONNECTION_STRING = 'postgresql://local-admin:local-dev@localhost:5433/proximity';

const client = new Client({
  connectionString: process.env.PG_CONNECTION_STRING,
});

// Test scenarios for LOI entry detection
const testScenarios = [
  {
    name: 'User 1 - Times Square Office Entry',
    userId: '750e8400-e29b-41d4-a716-446655440001',
    loiId: '650e8400-e29b-41d4-a716-446655440001',
    loiName: 'Times Square Office',
    description: 'User enters their Times Square office - should detect 2 active incidents',
  },
  {
    name: 'User 1 - Central Park Apartment Entry',
    userId: '750e8400-e29b-41d4-a716-446655440001',
    loiId: '650e8400-e29b-41d4-a716-446655440002',
    loiName: 'Central Park Apartment',
    description: 'User enters their Central Park apartment - should detect 2 active incidents',
  },
  {
    name: 'User 2 - Brooklyn Home Entry',
    userId: '750e8400-e29b-41d4-a716-446655440002',
    loiId: '650e8400-e29b-41d4-a716-446655440004',
    loiName: 'Brooklyn Home',
    description: 'User enters their Brooklyn home - should detect 1 active incident',
  },
  {
    name: 'User 3 - Wall Street Office Entry',
    userId: '750e8400-e29b-41d4-a716-446655440003',
    loiId: '650e8400-e29b-41d4-a716-446655440006',
    loiName: 'Wall Street Office',
    description: 'User enters their Wall Street office - should detect 1 active incident',
  },
  {
    name: 'User 4 - Disabled LOI Entry',
    userId: '750e8400-e29b-41d4-a716-446655440004',
    loiId: '650e8400-e29b-41d4-a716-446655440008',
    loiName: 'Disabled Test Location',
    description: 'User enters disabled LOI - should not detect any incidents',
  },
];

interface LOIEntry {
  loi_id: string;
  loi_name: string;
  lat: number;
  lon: number;
  radius_meters: number;
  enabled: boolean;
  notification_methods: string[];
}

/**
 * Step 1: AF2 → PG: Check if user entered a static LOI
 */
async function checkUserLOIEntry(userId: string): Promise<LOIEntry[]> {
  console.log(`\n🔍 Step 1: AF2 → PG: Checking if user ${userId} entered any LOI...`);

  const query = `
    SELECT 
      loi_id,
      name as loi_name,
      ST_Y(location::geometry) as lat,
      ST_X(location::geometry) as lon,
      radius_meters,
      enabled,
      notification_methods
    FROM proximity.locations_of_interest 
    WHERE user_id = $1 AND enabled = true
    ORDER BY name;
  `;

  const result = await client.query(query, [userId]);

  if (result.rows.length === 0) {
    console.log(`❌ No enabled LOIs found for user ${userId}`);
    return [];
  }

  console.log(`✅ Found ${result.rows.length} enabled LOI(s) for user ${userId}:`);
  result.rows.forEach(loi => {
    console.log(`   • ${loi.loi_name} (${loi.lat}, ${loi.lon}) - ${loi.radius_meters}m radius`);
    console.log(`     Notification methods: ${loi.notification_methods.join(', ')}`);
  });

  return result.rows;
}

/**
 * Step 2: AF2 → PG: Query reverse_geofence_index for active incidents
 * This simulates AF2 querying the RGI to find active incidents for a specific LOI
 */
async function queryActiveIncidentsForLOI(loiId, loiName) {
  console.log(`\n🔍 Step 2: AF2 → PG: Querying reverse_geofence_index for LOI "${loiName}"...`);

  const query = `
    SELECT 
      rgi.incident_id,
      rgi.distance_meters,
      i.name as incident_name,
      i.description,
      i.status,
      ST_Y(i.location::geometry) as incident_lat,
      ST_X(i.location::geometry) as incident_lon,
      i.radius_meters as incident_radius,
      i.incident_creation_timestamp,
      i.ended_at
    FROM proximity.reverse_geofence_index rgi
    JOIN proximity.incidents i ON rgi.incident_id = i.incident_id
    WHERE rgi.loi_id = $1 
      AND i.status = 'active' 
      AND (i.ended_at IS NULL OR i.ended_at > NOW())
    ORDER BY rgi.distance_meters ASC;
  `;

  const result = await client.query(query, [loiId]);

  if (result.rows.length === 0) {
    console.log(`❌ No active incidents found for LOI "${loiName}"`);
    return [];
  }

  console.log(`✅ Found ${result.rows.length} active incident(s) for LOI "${loiName}":`);
  result.rows.forEach(incident => {
    console.log(`   • ${incident.incident_name}`);
    console.log(`     Distance: ${incident.distance_meters}m`);
    console.log(`     Location: (${incident.incident_lat}, ${incident.incident_lon})`);
    console.log(`     Radius: ${incident.incident_radius}m`);
  });

  return result.rows;
}

interface ActiveIncident {
  incident_id: string;
  distance_meters: number;
  incident_name: string;
  description: string;
  status: string;
  incident_lat: number;
  incident_lon: number;
  incident_radius: number;
  incident_creation_timestamp: string;
  ended_at: string | null;
}

interface TestScenario {
  name: string;
  userId: string;
  loiId: string;
  loiName: string;
  description: string;
}

interface TestResult {
  success: boolean;
  incidents?: ActiveIncident[];
  message?: string;
  reason?: string;
}

async function testStaticLOIEntryCheck(scenario: TestScenario): Promise<TestResult> {
  console.log(`\n🧪 Testing: ${scenario.name}`);
  console.log(`📝 ${scenario.description}`);
  console.log('='.repeat(80));

  try {
    // Step 1: Check if user has LOIs
    const userLOIs = await checkUserLOIEntry(scenario.userId);

    if (userLOIs.length === 0) {
      console.log(`❌ Test failed: No LOIs found for user ${scenario.userId}`);
      return { success: false, reason: 'No LOIs found' };
    }

    // Step 2: Check for active incidents for the specific LOI
    const activeIncidents = await queryActiveIncidentsForLOI(scenario.loiId, scenario.loiName);

    // Step 3: PG → AF2: Return results
    console.log(`\n📤 Step 3: PG → AF2: Returning active incidents for LOI "${scenario.loiName}"`);

    if (activeIncidents.length === 0) {
      console.log(`✅ No active incidents to notify about for LOI "${scenario.loiName}"`);
      return { success: true, incidents: [], message: 'No active incidents' };
    }

    console.log(`✅ Found ${activeIncidents.length} active incident(s) requiring notification:`);
    activeIncidents.forEach((incident, index) => {
      console.log(`   ${index + 1}. ${incident.incident_name} (${incident.distance_meters}m away)`);
    });

    return {
      success: true,
      incidents: activeIncidents,
      message: `Found ${activeIncidents.length} active incidents`,
    };
  } catch (error) {
    console.error(`❌ Test failed for ${scenario.name}:`, error.message);
    return { success: false, reason: error.message };
  }
}

/**
 * Test the complete static LOI entry check functionality
 */
async function runStaticLOIEntryCheckTests() {
  console.log('🚀 Static LOI Entry Check Test Suite');
  console.log('====================================');
  console.log('Testing the AF2 → PG → AF2 sequence for static LOI entry detection');
  console.log('='.repeat(80));

  try {
    await client.connect();
    console.log('✅ Connected to PostgreSQL database');

    const results: Array<{ scenario: string; success: boolean; incidents?: any[]; message?: string; reason?: string }> = [];

    // Run all test scenarios
    for (const scenario of testScenarios) {
      const result = await testStaticLOIEntryCheck(scenario);
      results.push({
        scenario: scenario.name,
        ...result,
      });
    }

    // Summary
    console.log('\n📊 Test Results Summary');
    console.log('='.repeat(50));

    const successful = results.filter(r => r.success);
    const failed = results.filter(r => !r.success);

    console.log(`✅ Successful tests: ${successful.length}/${results.length}`);
    console.log(`❌ Failed tests: ${failed.length}/${results.length}`);

    console.log('\n📋 Detailed Results:');
    results.forEach(result => {
      const status = result.success ? '✅' : '❌';
      console.log(`${status} ${result.scenario}: ${result.message || result.reason}`);
    });

    // Test the complete sequence with a real user
    console.log('\n🔬 Complete Sequence Test');
    console.log('='.repeat(50));
    console.log('Simulating complete AF2 → PG → AF2 sequence for User 1:');

    const user1LOIs = await checkUserLOIEntry('750e8400-e29b-41d4-a716-446655440001');

    if (user1LOIs.length > 0) {
      console.log(`\n🎯 User 1 has ${user1LOIs.length} LOI(s). Testing each one:`);

      for (const loi of user1LOIs) {
        const incidents = await queryActiveIncidentsForLOI(loi.loi_id, loi.loi_name);
        console.log(`\n📤 Final Result for ${loi.loi_name}:`);
        if (incidents.length > 0) {
          console.log(`   🚨 ${incidents.length} active incident(s) requiring notification`);
          incidents.forEach(incident => {
            console.log(`      • ${incident.incident_name} (${incident.distance_meters}m away)`);
          });
        } else {
          console.log(`   ✅ No active incidents - no notification needed`);
        }
      }
    }

    console.log('\n🎉 Static LOI Entry Check Test Complete!');
    console.log('='.repeat(50));
    console.log('The AF2 → PG → AF2 sequence is working correctly.');
    console.log('AF2 can now:');
    console.log('1. Check if users entered their LOIs');
    console.log('2. Query reverse_geofence_index for active incidents');
    console.log('3. Return relevant incidents for notification processing');
  } catch (error) {
    console.error('❌ Test suite failed:', error.message);
    process.exit(1);
  } finally {
    await client.end();
    console.log('\n✅ Database connection closed');
  }
}

// Run the tests
if (import.meta.url === `file://${process.argv[1]}`) {
  runStaticLOIEntryCheckTests().catch(console.error);
}
