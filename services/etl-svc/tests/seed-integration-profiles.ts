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
import {
  sampleDbConfig,
  sampleMySqlConfig,
  sampleMssqlConfig,
  sampleOracleConfig,
  sampleWebServiceConfig,
  sampleEsriConfig,
  sampleScheduleConfig,
  sampleHourlyScheduleConfig,
  sampleDailyScheduleConfig,
  sampleWeeklyScheduleConfig,
} from './fixtures/profile-fixtures';
import type {
  DatabaseConfig,
  WebServiceConfig,
  ESRIConfig,
  FileLocationConfig,
  ScheduleConfig,
} from '../domain/entities/integration-profile.entity';

// Load .env from the service directory
loadDotenv({ path: resolve(__dirname, '..', '.env') });

const ETL_SERVICE_URL = process.env.ETL_SERVICE_URL || 'http://localhost:3010';
// Use tenant from JWT token to ensure profiles are visible in admin UI
const DEFAULT_TENANT_ID = '09260c17-f601-4ae6-93d2-a37fb2d61841';

type DataSourceConfig = DatabaseConfig | WebServiceConfig | ESRIConfig | FileLocationConfig;

interface CreateProfileRequest {
  type: 'cloud_pull';
  tenantId?: string;
  isActive: boolean;
  targetEntityType?: 'incident';
  shouldBatchEntities?: boolean;
  profileName?: string;
  dataSourceType?: 'database' | 'web_service' | 'esri_service' | 'file_location';
  dataSourceConfig?: DataSourceConfig;
  scheduleType?: 'interval' | 'specific_time' | 'one_time';
  scheduleConfig?: ScheduleConfig;
}

async function createProfile(profile: CreateProfileRequest): Promise<{ profile: { id: string; profileName: string } }> {
  const JWT_TOKEN =
    process.env.JWT_TOKEN ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzZXNzaW9uSWQiOiIyOTg3OTM3Ni0yNjhiLTRkYzEtYThhNS1jYTZlYmFjMTIxY2IiLCJ1c2VySWQiOiI2ZTIzMzhmNy00OTExLTRhYmUtOGYyMy1jZThlMmY5MDk3MjUiLCJleHRlcm5hbEF1dGhVc2VySWQiOiJkMTQ0NTE0Yy0xMWI0LTQ2YjItYmI0NC05ZDM0ZDNjNTQ0NDYiLCJlbWFpbCI6InJvbWFuLnNtZXRhbmluQGl2ZWx1bS5jb20iLCJpYXQiOjE3NjM5NjAzMTYsInRlbmFudElkIjoiMDkyNjBjMTctZjYwMS00YWU2LTkzZDItYTM3ZmIyZDYxODQxIiwicm9sZXMiOltdLCJleHAiOjE3NjM5ODkxMTZ9._1YuM_JE6G6zCDrIMCarDrOdEYnRJ1ywDzSq_0K5NJM';

  const response = await fetch(`${ETL_SERVICE_URL}/integration-profiles`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-tenant-id': profile.tenantId || DEFAULT_TENANT_ID,
      Authorization: `Bearer ${JWT_TOKEN}`,
    },
    body: JSON.stringify(profile),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to create profile: ${response.status} ${error}`);
  }

  return response.json() as Promise<{ profile: { id: string; profileName: string } }>;
}

async function main(): Promise<void> {
  // Parse tenant ID from command line or use default
  const args = process.argv.slice(2);
  const tenantIdArg = args.find(arg => arg.startsWith('--tenant-id='));
  const tenantId = tenantIdArg?.split('=')[1] || DEFAULT_TENANT_ID;

  console.log('🌱 Seeding integration profiles via API...');
  console.log(`📍 Tenant ID: ${tenantId}`);
  console.log(`🔗 API URL: ${ETL_SERVICE_URL}`);

  const profiles: Array<{ profile: { id: string; profileName: string } }> = [];

  // 1. NIFS - National Incident Features (ESRI)
  console.log('\nCreating: NIFS - National Incident Features');
  const nifsProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: true,
    targetEntityType: 'incident',
    shouldBatchEntities: false,
    profileName: 'NIFS - National Incident Features',
    dataSourceType: 'esri_service',
    dataSourceConfig: {
      serviceUrl: 'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/NIFS/FeatureServer',
      layerId: 0,
      credentials: {
        username: 'demo-user',
        password: 'demo-password',
      },
      pagingConfig: {
        pageSize: 1000,
        maxPages: 100,
      },
    } satisfies ESRIConfig,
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
    targetEntityType: 'incident',
    shouldBatchEntities: false,
    profileName: 'Test PostgreSQL - Recent Entities (Query)',
    dataSourceType: 'database',
    dataSourceConfig: {
      ...sampleDbConfig,
      host: 'test-postgres',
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
    } satisfies DatabaseConfig,
    scheduleType: 'interval',
    scheduleConfig: sampleScheduleConfig,
  });
  profiles.push(postgresQueryProfile);

  // 3. PostgreSQL - Stored Procedure
  console.log('Creating: Test PostgreSQL - Recent Entities (Stored Proc)');
  const postgresStoredProcProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: false,
    targetEntityType: 'incident',
    shouldBatchEntities: false,
    profileName: 'Test PostgreSQL - Recent Entities (Stored Proc)',
    dataSourceType: 'database',
    dataSourceConfig: {
      dbType: 'postgresql',
      host: 'test-postgres',
      port: 5432,
      database: 'test_db',
      username: 'test_admin',
      password: 'test_password_pg',
      storedProcedure: 'get_recent_entities',
      schema: 'public',
      ssl: false,
    } satisfies DatabaseConfig,
    scheduleType: 'interval',
    scheduleConfig: {
      intervalValue: 15,
      intervalUnit: 'minutes',
    },
  });
  profiles.push(postgresStoredProcProfile);

  // 4. CalFire Active Incidents - Daily Sync (Web Service)
  console.log('Creating: CalFire - Active Incidents');
  const calFireProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: true,
    targetEntityType: 'incident',
    shouldBatchEntities: false,
    profileName: 'CalFire - Active Incidents',
    dataSourceType: 'web_service',
    dataSourceConfig: {
      endpointUrl: 'https://www.fire.ca.gov/umbraco/api/IncidentApi/List?inactive=false',
      serviceType: 'rest',
      authMethod: 'none',
      timeout: 30000,
    } satisfies WebServiceConfig,
    scheduleType: 'specific_time',
    scheduleConfig: sampleDailyScheduleConfig,
  });
  profiles.push(calFireProfile);

  // 5. MySQL - Query
  console.log('Creating: Test MySQL - Recent Entities (Query)');
  const mysqlQueryProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: false,
    targetEntityType: 'incident',
    shouldBatchEntities: false,
    profileName: 'Test MySQL - Recent Entities (Query)',
    dataSourceType: 'database',
    dataSourceConfig: {
      ...sampleMySqlConfig,
      host: 'test-mysql',
      password: 'test_password_mysql',
    } satisfies DatabaseConfig,
    scheduleType: 'interval',
    scheduleConfig: sampleScheduleConfig,
  });
  profiles.push(mysqlQueryProfile);

  // 6. MySQL - Stored Procedure
  console.log('Creating: Test MySQL - Recent Entities (Stored Proc)');
  const mysqlStoredProcProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: false,
    targetEntityType: 'incident',
    shouldBatchEntities: false,
    profileName: 'Test MySQL - Recent Entities (Stored Proc)',
    dataSourceType: 'database',
    dataSourceConfig: {
      dbType: 'mysql',
      host: 'test-mysql',
      port: 3306,
      database: 'test_db',
      username: 'test_admin',
      password: 'test_password_mysql',
      storedProcedure: 'get_recent_entities',
      ssl: false,
    } satisfies DatabaseConfig,
    scheduleType: 'interval',
    scheduleConfig: sampleScheduleConfig,
  });
  profiles.push(mysqlStoredProcProfile);

  // 7. MSSQL - Query
  console.log('Creating: Test MSSQL - Recent Entities (Query)');
  const mssqlQueryProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: false,
    targetEntityType: 'incident',
    shouldBatchEntities: false,
    profileName: 'Test MSSQL - Recent Entities (Query)',
    dataSourceType: 'database',
    dataSourceConfig: {
      ...sampleMssqlConfig,
      host: 'test-mssql',
    } satisfies DatabaseConfig,
    scheduleType: 'interval',
    scheduleConfig: sampleScheduleConfig,
  });
  profiles.push(mssqlQueryProfile);

  // 8. MSSQL - Stored Procedure
  console.log('Creating: Test MSSQL - Recent Entities (Stored Proc)');
  const mssqlStoredProcProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: false,
    targetEntityType: 'incident',
    shouldBatchEntities: false,
    profileName: 'Test MSSQL - Recent Entities (Stored Proc)',
    dataSourceType: 'database',
    dataSourceConfig: {
      dbType: 'mssql',
      host: 'test-mssql',
      port: 1433,
      database: 'test_db',
      username: 'sa',
      password: 'TestPassword123!',
      storedProcedure: 'get_recent_entities',
      schema: 'dbo',
      ssl: false,
    } satisfies DatabaseConfig,
    scheduleType: 'interval',
    scheduleConfig: sampleScheduleConfig,
  });
  profiles.push(mssqlStoredProcProfile);

  // 9. Weather API - Hourly Updates (Web Service)
  console.log('Creating: Weather API - Hourly Updates');
  const weatherApiProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: true,
    targetEntityType: 'incident',
    shouldBatchEntities: false,
    profileName: 'Weather API - Hourly Updates',
    dataSourceType: 'web_service',
    dataSourceConfig: {
      endpointUrl: 'https://api.weather.gov/alerts/active?area=CA',
      serviceType: 'rest',
      authMethod: 'none',
      timeout: 30000,
    } satisfies WebServiceConfig,
    scheduleType: 'interval',
    scheduleConfig: sampleHourlyScheduleConfig,
  });
  profiles.push(weatherApiProfile);

  // 10. NIFS - Weekly Full Sync (ESRI)
  console.log('Creating: NIFS - Weekly Full Sync');
  const nifsWeeklyProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: true,
    targetEntityType: 'incident',
    shouldBatchEntities: false,
    profileName: 'NIFS - Weekly Full Sync',
    dataSourceType: 'esri_service',
    dataSourceConfig: sampleEsriConfig,
    scheduleType: 'specific_time',
    scheduleConfig: sampleWeeklyScheduleConfig,
  });
  profiles.push(nifsWeeklyProfile);

  // 11. Oracle - Query
  console.log('Creating: Test Oracle - Recent Entities (Query)');
  const oracleQueryProfile = await createProfile({
    type: 'cloud_pull',
    tenantId,
    isActive: false,
    targetEntityType: 'incident',
    shouldBatchEntities: false,
    profileName: 'Test Oracle - Recent Entities (Query)',
    dataSourceType: 'database',
    dataSourceConfig: {
      ...sampleOracleConfig,
      host: 'test-oracle',
    } satisfies DatabaseConfig,
    scheduleType: 'interval',
    scheduleConfig: sampleScheduleConfig,
  });
  profiles.push(oracleQueryProfile);

  console.log('\n✅ Successfully created integration profiles:');
  profiles.forEach((result, index) => {
    console.log(`${index + 1}. ${result.profile?.profileName || 'Unknown'} - ID: ${result.profile?.id || 'Unknown'}`);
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
