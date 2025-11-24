#!/usr/bin/env tsx

/**
 * Seed Integration Profiles Script
 *
 * Creates sample integration profiles for development and testing via the service API.
 * This ensures Temporal workflows and schedules are properly created.
 *
 * Database profiles connect to test databases created in /test-databases:
 * - PostgreSQL (test-postgres:5432)
 * - MySQL (test-mysql:3306)
 * - MSSQL (test-mssql:1433)
 * - Oracle (test-oracle:1521)
 *
 * Prerequisites:
 *   1. Run test databases: cd test-databases && ./setup.sh
 *   2. Ensure ETL service is on test-db-network
 *   3. Start ETL service
 *
 * Usage:
 *   pnpm seed:integration-profiles
 *   pnpm seed:integration-profiles --tenant-id=<uuid>
 */

import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';

// Load .env from the service directory
loadDotenv({ path: resolve(__dirname, '.env') });

const ETL_SERVICE_URL = process.env.ETL_SERVICE_URL || 'http://localhost:3010';
// Use tenant from JWT token to ensure profiles are visible in admin UI
const DEFAULT_TENANT_ID = '09260c17-f601-4ae6-93d2-a37fb2d61841';

interface CreateProfileRequest {
  type: 'cloud_pull';
  tenantId?: string;
  isActive: boolean;
  destinationService?: string;
  profileName?: string;
  dataSourceType?: string;
  dbConfig?: any;
  webServiceConfig?: any;
  esriConfig?: any;
  fileLocationConfig?: any;
  scheduleType?: string;
  scheduleConfig?: any;
}

async function createProfile(profile: CreateProfileRequest): Promise<any> {
  const JWT_TOKEN = process.env.JWT_TOKEN || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzZXNzaW9uSWQiOiIyOTg3OTM3Ni0yNjhiLTRkYzEtYThhNS1jYTZlYmFjMTIxY2IiLCJ1c2VySWQiOiI2ZTIzMzhmNy00OTExLTRhYmUtOGYyMy1jZThlMmY5MDk3MjUiLCJleHRlcm5hbEF1dGhVc2VySWQiOiJkMTQ0NTE0Yy0xMWI0LTQ2YjItYmI0NC05ZDM0ZDNjNTQ0NDYiLCJlbWFpbCI6InJvbWFuLnNtZXRhbmluQGl2ZWx1bS5jb20iLCJpYXQiOjE3NjM5NjAzMTYsInRlbmFudElkIjoiMDkyNjBjMTctZjYwMS00YWU2LTkzZDItYTM3ZmIyZDYxODQxIiwicm9sZXMiOltdLCJleHAiOjE3NjM5ODkxMTZ9._1YuM_JE6G6zCDrIMCarDrOdEYnRJ1ywDzSq_0K5NJM';
  
  const response = await fetch(`${ETL_SERVICE_URL}/integration-profiles`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-tenant-id': profile.tenantId || DEFAULT_TENANT_ID,
      'Authorization': `Bearer ${JWT_TOKEN}`,
    },
    body: JSON.stringify(profile),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to create profile: ${response.status} ${error}`);
  }

  return response.json();
}

async function main(): Promise<void> {
  // Parse tenant ID from command line or use default
  const args = process.argv.slice(2);
  const tenantIdArg = args.find(arg => arg.startsWith('--tenant-id='));
  const tenantId = tenantIdArg?.split('=')[1] || DEFAULT_TENANT_ID;

  console.log('🌱 Seeding integration profiles via API...');
  console.log(`📍 Tenant ID: ${tenantId}`);
  console.log(`🔗 API URL: ${ETL_SERVICE_URL}`);

  const profiles = [];

  // 1. NIFS - National Incident Features
  console.log('Creating: NIFS - National Incident Features');
  const nifsProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: true,
    destinationService: 'incident',
    profileName: 'NIFS - National Incident Features',
    dataSourceType: 'esri_service',
    esriConfig: {
      serviceUrl: 'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/NIFS/FeatureServer',
      credentials: {
        username: 'demo-user',
        password: 'demo-password',
      },
      pagingConfig: {
        pageSize: 1000,
        maxPages: 100,
      },
    },
    scheduleType: 'interval',
    scheduleConfig: {
      intervalValue: 15,
      intervalUnit: 'minutes',
    },
  });
  profiles.push(nifsProfile);

  // 2. PostgreSQL - Query
  console.log('Creating: Test PostgreSQL - Recent Entities (Query)');
  const postgresQueryProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: false,
    destinationService: 'cad',
    profileName: 'Test PostgreSQL - Recent Entities (Query)',
    dataSourceType: 'database',
    dbConfig: {
      dbType: 'postgresql',
      host: 'test-postgres',
      port: 5432,
      database: 'test_db',
      username: 'test_admin',
      password: 'test_password_pg',
      query: `
        SELECT 
          id,
          entity_type,
          name,
          status,
          data,
          created_at,
          updated_at
        FROM entities
        WHERE updated_at > NOW() - INTERVAL '1 hour'
        ORDER BY updated_at DESC
        LIMIT 100
      `.trim(),
      schema: 'public',
      ssl: false,
    },
    scheduleType: 'interval',
    scheduleConfig: {
      intervalValue: 10,
      intervalUnit: 'minutes',
    },
  });
  profiles.push(postgresQueryProfile);

  // 3. PostgreSQL - Stored Procedure
  console.log('Creating: Test PostgreSQL - Recent Entities (Stored Proc)');
  const postgresStoredProcProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: false,
    destinationService: 'cad',
    profileName: 'Test PostgreSQL - Recent Entities (Stored Proc)',
    dataSourceType: 'database',
    dbConfig: {
      dbType: 'postgresql',
      host: 'test-postgres',
      port: 5432,
      database: 'test_db',
      username: 'test_admin',
      password: 'test_password_pg',
      storedProcedure: 'get_recent_entities',
      schema: 'public',
      ssl: false,
    },
    scheduleType: 'interval',
    scheduleConfig: {
      intervalValue: 15,
      intervalUnit: 'minutes',
    },
  });
  profiles.push(postgresStoredProcProfile);

  // 4. CalFire Active Incidents - Daily Sync (SpecificTime schedule)
  console.log('Creating: CalFire - Active Incidents');
  const calFireProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: true,
    destinationService: 'incident',
    profileName: 'CalFire - Active Incidents',
    dataSourceType: 'web_service',
    webServiceConfig: {
      endpointUrl: 'https://www.fire.ca.gov/umbraco/api/IncidentApi/List?inactive=false',
      serviceType: 'rest',
      authMethod: 'none',
      timeout: 30000,
    },
    scheduleType: 'specific_time',
    scheduleConfig: {
      time: '06:00',
      frequency: 'daily',
    },
  });
  profiles.push(calFireProfile);

  // 5. MySQL - Query
  console.log('Creating: Test MySQL - Recent Entities (Query)');
  const mysqlQueryProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: false,
    destinationService: 'cad',
    profileName: 'Test MySQL - Recent Entities (Query)',
    dataSourceType: 'database',
    dbConfig: {
      dbType: 'mysql',
      host: 'test-mysql',
      port: 3306,
      database: 'test_db',
      username: 'test_admin',
      password: 'test_password_mysql',
      query: `
        SELECT 
          id,
          entity_type,
          name,
          status,
          data,
          created_at,
          updated_at
        FROM entities
        WHERE updated_at > DATE_SUB(NOW(), INTERVAL 1 HOUR)
        ORDER BY updated_at DESC
        LIMIT 100
      `.trim(),
      ssl: false,
    },
    scheduleType: 'interval',
    scheduleConfig: {
      intervalValue: 5,
      intervalUnit: 'minutes',
    },
  });
  profiles.push(mysqlQueryProfile);

  // 6. MySQL - Stored Procedure
  console.log('Creating: Test MySQL - Recent Entities (Stored Proc)');
  const mysqlStoredProcProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: false,
    destinationService: 'cad',
    profileName: 'Test MySQL - Recent Entities (Stored Proc)',
    dataSourceType: 'database',
    dbConfig: {
      dbType: 'mysql',
      host: 'test-mysql',
      port: 3306,
      database: 'test_db',
      username: 'test_admin',
      password: 'test_password_mysql',
      storedProcedure: 'get_recent_entities',
      ssl: false,
    },
    scheduleType: 'interval',
    scheduleConfig: {
      intervalValue: 10,
      intervalUnit: 'minutes',
    },
  });
  profiles.push(mysqlStoredProcProfile);

  // 7. MSSQL - Query
  console.log('Creating: Test MSSQL - Recent Entities (Query)');
  const mssqlQueryProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: false,
    destinationService: 'cad',
    profileName: 'Test MSSQL - Recent Entities (Query)',
    dataSourceType: 'database',
    dbConfig: {
      dbType: 'mssql',
      host: 'test-mssql',
      port: 1433,
      database: 'test_db',
      username: 'sa',
      password: 'TestPassword123!',
      query: `
        SELECT TOP 100
          id,
          entity_type,
          name,
          status,
          data,
          created_at,
          updated_at
        FROM entities
        WHERE updated_at > DATEADD(hour, -1, GETDATE())
        ORDER BY updated_at DESC
      `.trim(),
      schema: 'dbo',
      ssl: false,
    },
    scheduleType: 'interval',
    scheduleConfig: {
      intervalValue: 5,
      intervalUnit: 'minutes',
    },
  });
  profiles.push(mssqlQueryProfile);

  // 7b. MSSQL - Stored Procedure
  console.log('Creating: Test MSSQL - Recent Entities (Stored Proc)');
  const mssqlStoredProcProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: false,
    destinationService: 'cad',
    profileName: 'Test MSSQL - Recent Entities (Stored Proc)',
    dataSourceType: 'database',
    dbConfig: {
      dbType: 'mssql',
      host: 'test-mssql',
      port: 1433,
      database: 'test_db',
      username: 'sa',
      password: 'TestPassword123!',
      storedProcedure: 'get_recent_entities',
      schema: 'dbo',
      ssl: false,
    },
    scheduleType: 'interval',
    scheduleConfig: {
      intervalValue: 10,
      intervalUnit: 'minutes',
    },
  });
  profiles.push(mssqlStoredProcProfile);

  // 8. Weather API - Hourly Updates (Interval schedule with short duration)
  console.log('Creating: Weather API - Hourly Updates');
  const weatherApiProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: true,
    destinationService: 'cad',
    profileName: 'Weather API - Hourly Updates',
    dataSourceType: 'web_service',
    webServiceConfig: {
      endpointUrl: 'https://api.weather.gov/alerts/active?area=CA',
      serviceType: 'rest',
      authMethod: 'none',
      timeout: 30000,
    },
    scheduleType: 'interval',
    scheduleConfig: {
      intervalValue: 1,
      intervalUnit: 'hours',
    },
  });
  profiles.push(weatherApiProfile);

  // 9. NIFS - Weekly Full Sync (SpecificTime schedule - weekly)
  console.log('Creating: NIFS - Weekly Full Sync');
  const nifsWeeklyProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: true,
    destinationService: 'incident',
    profileName: 'NIFS - Weekly Full Sync',
    dataSourceType: 'esri_service',
    esriConfig: {
      serviceUrl: 'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/NIFS/FeatureServer',
      credentials: {
        username: 'demo-user',
        password: 'demo-password',
      },
      pagingConfig: {
        pageSize: 1000,
        maxPages: 100,
      },
    },
    scheduleType: 'specific_time',
    scheduleConfig: {
      time: '02:00',
      frequency: 'weekly',
      dayOfWeek: 0, // Sunday
    },
  });
  profiles.push(nifsWeeklyProfile);

  // 10. Oracle - Query
  console.log('Creating: Test Oracle - Recent Entities (Query)');
  const oracleQueryProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: false,
    destinationService: 'cad',
    profileName: 'Test Oracle - Recent Entities (Query)',
    dataSourceType: 'database',
    dbConfig: {
      dbType: 'oracle',
      host: 'test-oracle',
      port: 1521,
      database: 'XEPDB1',
      username: 'test_admin',
      password: 'test_password_oracle',
      query: `
        SELECT * FROM (
          SELECT 
            id,
            entity_type,
            name,
            status,
            data,
            created_at,
            updated_at
          FROM entities
          WHERE updated_at > SYSDATE - INTERVAL '1' HOUR
          ORDER BY updated_at DESC
        ) WHERE ROWNUM <= 100
      `.trim(),
      schema: 'test_admin',
      ssl: false,
    },
    scheduleType: 'interval',
    scheduleConfig: {
      intervalValue: 5,
      intervalUnit: 'minutes',
    },
  });
  profiles.push(oracleQueryProfile);

  console.log('\n✅ Successfully created integration profiles:');
  profiles.forEach((profile, index) => {
    console.log(
      `${index + 1}. ${profile.profile?.profileName || 'Unknown'} - ID: ${profile.profile?.id || 'Unknown'}`,
    );
  });

  console.log(`\n📊 Total profiles created: ${profiles.length}`);
  console.log('\n💡 Note: Database profiles are created as inactive (isActive=false).');
  console.log('   Other profiles (ESRI, Web Services) are active.');
  console.log('   Activate database profiles via Admin UI or API after test databases are running.');
  console.log('\n🗄️  Database profiles connect to test databases:');
  console.log('   - PostgreSQL: test-postgres:5432');
  console.log('   - MySQL: test-mysql:3306');
  console.log('   - MSSQL: test-mssql:1433');
  console.log('   - Oracle: test-oracle:1521');
  console.log('\n📖 See test-databases/CREDENTIALS.md for setup instructions.');
  console.log('   Check Temporal UI at http://localhost:8233 to verify workflows.');

  process.exit(0);
}

main().catch((error: unknown) => {
  console.error('❌ Error seeding integration profiles:', error);
  if (error instanceof Error) {
    console.error('Message:', error.message);
    console.error('Stack:', error.stack);
  }
  process.exit(1);
});
