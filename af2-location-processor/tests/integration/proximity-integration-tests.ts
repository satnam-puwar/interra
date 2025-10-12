#!/usr/bin/env node

/**
 * Proximity Notification Service - Integration Test Suite
 *
 * This test suite validates the core functionality of the proximity notification service,
 * including static LOI entry checks, incident detection, and notification processing.
 *
 * Test Categories:
 * - Static LOI Entry Check (AF2 → PG → AF2 sequence)
 * - Incident Proximity Detection
 * - Notification Method Validation
 * - Database Schema Validation
 * - Edge Cases and Error Handling
 *
 * Usage: node tests/integration/proximity-integration-tests.js
 */

import { Client } from 'pg';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

// Test configuration
const TEST_CONFIG = {
  PG_CONNECTION_STRING: 'postgresql://local-admin:local-dev@localhost:5433/proximity',
  TEST_USERS: {
    BUSINESS_PROFESSIONAL: '750e8400-e29b-41d4-a716-446655440001',
    BROOKLYN_RESIDENT: '750e8400-e29b-41d4-a716-446655440002',
    WALL_STREET_PROFESSIONAL: '750e8400-e29b-41d4-a716-446655440003',
    DISABLED_LOI_USER: '750e8400-e29b-41d4-a716-446655440004',
    ALL_NOTIFICATIONS_USER: '750e8400-e29b-41d4-a716-446655440005',
  },
  TEST_LOIS: {
    TIMES_SQUARE_OFFICE: '650e8400-e29b-41d4-a716-446655440001',
    CENTRAL_PARK_APARTMENT: '650e8400-e29b-41d4-a716-446655440002',
    BROOKLYN_HOME: '650e8400-e29b-41d4-a716-446655440004',
    WALL_STREET_OFFICE: '650e8400-e29b-41d4-a716-446655440006',
    DISABLED_LOI: '650e8400-e29b-41d4-a716-446655440008',
  },
  TEST_INCIDENTS: {
    TIMES_SQUARE_FIRE: '550e8400-e29b-41d4-a716-446655440001',
    CENTRAL_PARK_GAS_LEAK: '550e8400-e29b-41d4-a716-446655440002',
    BROOKLYN_BRIDGE_ACCIDENT: '550e8400-e29b-41d4-a716-446655440003',
    WALL_STREET_SECURITY: '550e8400-e29b-41d4-a716-446655440004',
  },
};

// Test result tracking
class TestSuite {
  tests: Array<{ name: string; status: string; duration: number; error?: string }>;
  passed: number;
  failed: number;
  client: Client | null;

  constructor() {
    this.tests = [];
    this.passed = 0;
    this.failed = 0;
    this.client = null;
  }

  async connect() {
    this.client = new Client({
      connectionString: TEST_CONFIG.PG_CONNECTION_STRING,
    });
    await this.client.connect();
  }

  async disconnect() {
    if (this.client) {
      await this.client.end();
    }
  }

  async runTest(name, testFn) {
    const startTime = Date.now();
    try {
      console.log(`  ✓ ${name}...`);
      await testFn();
      const duration = Date.now() - startTime;
      this.tests.push({ name, status: 'PASSED', duration });
      this.passed++;
      console.log(`    ✅ PASSED (${duration}ms)`);
    } catch (error) {
      const duration = Date.now() - startTime;
      this.tests.push({ name, status: 'FAILED', duration, error: error.message });
      this.failed++;
      console.log(`    ❌ FAILED (${duration}ms): ${error.message}`);
    }
  }

  printSummary() {
    console.log('\n' + '='.repeat(80));
    console.log('📊 TEST SUMMARY');
    console.log('='.repeat(80));
    console.log(`Total Tests: ${this.tests.length}`);
    console.log(`Passed: ${this.passed} ✅`);
    console.log(`Failed: ${this.failed} ❌`);
    console.log(`Success Rate: ${((this.passed / this.tests.length) * 100).toFixed(1)}%`);

    if (this.failed > 0) {
      console.log('\n❌ FAILED TESTS:');
      this.tests
        .filter(test => test.status === 'FAILED')
        .forEach(test => {
          console.log(`  - ${test.name}: ${test.error}`);
        });
    }

    console.log('\n' + '='.repeat(80));
    return this.failed === 0;
  }
}

// Static LOI Entry Check Tests
class StaticLOITests {
  testSuite: TestSuite;
  
  constructor(testSuite: TestSuite) {
    this.testSuite = testSuite;
  }

  async testUserLOIDetection() {
    const query = `
      SELECT loi_id, user_id, name, ST_AsText(location) as location, radius_meters, enabled
      FROM proximity.locations_of_interest 
      WHERE user_id = $1 AND enabled = true
    `;

    const result = await this.testSuite.client!.query(query, [TEST_CONFIG.TEST_USERS.BUSINESS_PROFESSIONAL]);

    if (result.rows.length === 0) {
      throw new Error('No LOIs found for business professional user');
    }

    const loi = result.rows[0];
    if (loi.loi_id !== TEST_CONFIG.TEST_LOIS.TIMES_SQUARE_OFFICE) {
      throw new Error(`Expected Times Square office LOI, got ${loi.loi_id}`);
    }
  }

  async testLOIEntryCheck() {
    const query = `
      SELECT rgi.incident_id, rgi.distance_meters, i.name, i.status
      FROM proximity.reverse_geofence_index rgi
      JOIN proximity.incidents i ON rgi.incident_id = i.incident_id
      WHERE rgi.loi_id = $1 AND rgi.user_id = $2
      AND (i.ended_at IS NULL OR i.ended_at > NOW())
    `;

    const result = await this.testSuite.client!.query(query, [
      TEST_CONFIG.TEST_LOIS.TIMES_SQUARE_OFFICE,
      TEST_CONFIG.TEST_USERS.BUSINESS_PROFESSIONAL
    ]);

    if (result.rows.length === 0) {
      throw new Error('No active incidents found for Times Square office LOI');
    }

    const incident = result.rows[0];
    if (incident.incident_id !== TEST_CONFIG.TEST_INCIDENTS.TIMES_SQUARE_FIRE) {
      throw new Error(`Expected Times Square fire incident, got ${incident.incident_id}`);
    }
  }

  async testCompleteLOISequence() {
    // Test the complete AF2 → PG → AF2 sequence
    const userLocation = { lat: 40.7580, lon: -73.9851 }; // Times Square

    // 1. Check if user entered any LOI
    const loiQuery = `
      SELECT loi_id, user_id, radius_meters, ST_Distance(location, ST_GeogFromText($1)) as distance
      FROM proximity.locations_of_interest 
      WHERE user_id = $2 AND enabled = true
      AND ST_DWithin(location, ST_GeogFromText($1), radius_meters)
    `;

    const point = `POINT(${userLocation.lon} ${userLocation.lat})`;
    const loiResult = await this.testSuite.client!.query(loiQuery, [
      point,
      TEST_CONFIG.TEST_USERS.BUSINESS_PROFESSIONAL
    ]);

    if (loiResult.rows.length === 0) {
      throw new Error('User should be within Times Square office LOI');
    }

    // 2. Get active incidents for the LOI
    const incidentQuery = `
      SELECT rgi.incident_id, rgi.distance_meters, i.name
      FROM proximity.reverse_geofence_index rgi
      JOIN proximity.incidents i ON rgi.incident_id = i.incident_id
      WHERE rgi.loi_id = $1 AND rgi.user_id = $2
      AND (i.ended_at IS NULL OR i.ended_at > NOW())
    `;

    const incidentResult = await this.testSuite.client!.query(incidentQuery, [
      loiResult.rows[0].loi_id,
      TEST_CONFIG.TEST_USERS.BUSINESS_PROFESSIONAL
    ]);

    if (incidentResult.rows.length === 0) {
      throw new Error('Should find active incidents for LOI entry');
    }
  }

  async testDisabledLOIFiltering() {
    const query = `
      SELECT COUNT(*) as count
      FROM proximity.locations_of_interest 
      WHERE user_id = $1 AND enabled = false
    `;

    const result = await this.testSuite.client!.query(query, [TEST_CONFIG.TEST_USERS.DISABLED_LOI_USER]);

    if (parseInt(result.rows[0].count) === 0) {
      throw new Error('Should have disabled LOI for testing');
    }
  }
}

// Incident Detection Tests
class IncidentTests {
  testSuite: TestSuite;
  
  constructor(testSuite: TestSuite) {
    this.testSuite = testSuite;
  }

  async testActiveIncidentFiltering() {
    const query = `
      SELECT incident_id, name, status, ended_at
      FROM proximity.incidents 
      WHERE status = 'active' AND (ended_at IS NULL OR ended_at > NOW())
    `;

    const result = await this.testSuite.client!.query(query);

    if (result.rows.length === 0) {
      throw new Error('Should have active incidents for testing');
    }

    // Verify all returned incidents are actually active
    for (const incident of result.rows) {
      if (incident.status !== 'active') {
        throw new Error(`Incident ${incident.incident_id} should be active`);
      }
    }
  }

  async testIncidentProximityCalculation() {
    const query = `
      SELECT 
        i.incident_id,
        i.name,
        ST_AsText(i.location) as location,
        i.radius_meters,
        ST_Distance(i.location, ST_GeogFromText('POINT(-73.9851 40.7580)')) as distance_to_times_square
      FROM proximity.incidents i
      WHERE i.status = 'active' AND (i.ended_at IS NULL OR i.ended_at > NOW())
    `;

    const result = await this.testSuite.client!.query(query);

    if (result.rows.length === 0) {
      throw new Error('Should have active incidents for proximity testing');
    }

    // Check that Times Square fire is within its radius
    const timesSquareFire = result.rows.find(row => row.incident_id === TEST_CONFIG.TEST_INCIDENTS.TIMES_SQUARE_FIRE);
    if (!timesSquareFire) {
      throw new Error('Times Square fire incident not found');
    }

    if (timesSquareFire.distance_to_times_square > timesSquareFire.radius_meters) {
      throw new Error('Times Square fire should be within its notification radius');
    }
  }
}

// Notification Tests
class NotificationTests {
  testSuite: TestSuite;
  
  constructor(testSuite: TestSuite) {
    this.testSuite = testSuite;
  }

  async testNotificationMethodValidation() {
    const query = `
      SELECT loi_id, user_id, notification_methods
      FROM proximity.locations_of_interest 
      WHERE enabled = true
    `;

    const result = await this.testSuite.client!.query(query);

    if (result.rows.length === 0) {
      throw new Error('Should have enabled LOIs for notification testing');
    }

    // Verify notification methods are valid
    const validMethods = ['push', 'email', 'sms'];
    for (const loi of result.rows) {
      for (const method of loi.notification_methods) {
        if (!validMethods.includes(method)) {
          throw new Error(`Invalid notification method: ${method}`);
        }
      }
    }
  }

  async testNotificationPriority() {
    // Test that critical incidents have higher priority
    const query = `
      SELECT incident_id, name, metadata->>'severity' as severity
      FROM proximity.incidents 
      WHERE status = 'active' AND (ended_at IS NULL OR ended_at > NOW())
      ORDER BY 
        CASE metadata->>'severity'
          WHEN 'critical' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
          ELSE 5
        END
    `;

    const result = await this.testSuite.client!.query(query);

    if (result.rows.length === 0) {
      throw new Error('Should have active incidents for priority testing');
    }

    // Verify critical incidents come first
    const criticalIncidents = result.rows.filter(row => row.severity === 'critical');
    if (criticalIncidents.length > 0) {
      const firstIncident = result.rows[0];
      if (firstIncident.severity !== 'critical') {
        throw new Error('Critical incidents should have highest priority');
      }
    }
  }
}

// Database Tests
class DatabaseTests {
  testSuite: TestSuite;
  
  constructor(testSuite: TestSuite) {
    this.testSuite = testSuite;
  }

  async testDatabaseSchema() {
    // Test that all required tables exist
    const tables = ['incidents', 'locations_of_interest', 'reverse_geofence_index'];

    for (const table of tables) {
      const query = `
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'proximity' AND table_name = $1
        )
      `;

      const result = await this.testSuite.client!.query(query, [table]);

      if (!result.rows[0].exists) {
        throw new Error(`Required table proximity.${table} does not exist`);
      }
    }
  }

  async testPostGISExtension() {
    const query = 'SELECT PostGIS_Version() as version';
    const result = await this.testSuite.client!.query(query);

    if (!result.rows[0].version) {
      throw new Error('PostGIS extension is not installed or not working');
    }
  }

  async testDataIntegrity() {
    // Test referential integrity
    const query = `
      SELECT COUNT(*) as orphaned_rgi
      FROM proximity.reverse_geofence_index rgi
      LEFT JOIN proximity.incidents i ON rgi.incident_id = i.incident_id
      LEFT JOIN proximity.locations_of_interest loi ON rgi.loi_id = loi.loi_id
      WHERE i.incident_id IS NULL OR loi.loi_id IS NULL
    `;

    const result = await this.testSuite.client!.query(query);
    const orphanedCount = parseInt(result.rows[0].orphaned_rgi);

    if (orphanedCount > 0) {
      throw new Error(`Found ${orphanedCount} orphaned RGI entries`);
    }
  }
}

// Main test runner
async function runIntegrationTests() {
  console.log('🚀 Proximity Notification Service - Integration Test Suite');
  console.log('='.repeat(80));
  console.log('Testing core functionality including static LOI entry checks');
  console.log('='.repeat(80));

  const testSuite = new TestSuite();
  let exitCode = 0;

  try {
    await testSuite.connect();

    // Initialize test classes
    const staticLOITests = new StaticLOITests(testSuite);
    const incidentTests = new IncidentTests(testSuite);
    const notificationTests = new NotificationTests(testSuite);
    const databaseTests = new DatabaseTests(testSuite);

    // Static LOI Entry Check Tests
    console.log('\n📍 Static LOI Entry Check Tests');
    console.log('='.repeat(60));

    await testSuite.runTest('User LOI Detection', () => staticLOITests.testUserLOIDetection());
    await testSuite.runTest('LOI Entry Check', () => staticLOITests.testLOIEntryCheck());
    await testSuite.runTest('Complete LOI Sequence', () =>
      staticLOITests.testCompleteLOISequence(),
    );
    await testSuite.runTest('Disabled LOI Filtering', () =>
      staticLOITests.testDisabledLOIFiltering(),
    );

    // Incident Tests
    console.log('\n🚨 Incident Detection Tests');
    console.log('='.repeat(60));

    await testSuite.runTest('Active Incident Filtering', () =>
      incidentTests.testActiveIncidentFiltering(),
    );
    await testSuite.runTest('Incident Proximity Calculation', () =>
      incidentTests.testIncidentProximityCalculation(),
    );

    // Notification Tests
    console.log('\n🔔 Notification Tests');
    console.log('='.repeat(60));

    await testSuite.runTest('Notification Method Validation', () =>
      notificationTests.testNotificationMethodValidation(),
    );
    await testSuite.runTest('Notification Priority', () =>
      notificationTests.testNotificationPriority(),
    );

    // Database Tests
    console.log('\n🗄️ Database Tests');
    console.log('='.repeat(60));

    await testSuite.runTest('Database Schema', () => databaseTests.testDatabaseSchema());
    await testSuite.runTest('PostGIS Extension', () => databaseTests.testPostGISExtension());
    await testSuite.runTest('Data Integrity', () => databaseTests.testDataIntegrity());

  } catch (error) {
    console.error('❌ Test suite failed:', error);
    exitCode = 1;
  } finally {
    await testSuite.disconnect();
  }

  // Print summary and exit
  const success = testSuite.printSummary();
  process.exit(exitCode || (success ? 0 : 1));
}

// Run tests if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runIntegrationTests().catch(console.error);
}

export { runIntegrationTests };