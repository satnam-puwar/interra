/**
 * Test Fixtures for Integration Profiles
 *
 * Provides reusable test data builders and sample configurations for integration profile tests.
 */

import { UUID } from '@intterra/shared-domain/value-objects';
import type { EntityMetadata } from '@intterra/shared-domain/entities';
import type {
  IntegrationProfileAttributes,
  DatabaseConfig,
  WebServiceConfig,
  ESRIConfig,
  FileLocationConfig,
  ScheduleConfig,
} from '../../domain/entities/integration-profile.entity';

// ===== Sample Configurations =====

export const sampleDbConfig: DatabaseConfig = {
  dbType: 'postgresql',
  host: 'localhost',
  port: 5432,
  database: 'test_db',
  username: 'test_user',
  password: 'test_password',
  query: 'SELECT * FROM incidents WHERE updated_at > NOW() - INTERVAL 1 HOUR',
  schema: 'public',
  ssl: false,
};

export const sampleMySqlConfig: DatabaseConfig = {
  dbType: 'mysql',
  host: 'localhost',
  port: 3306,
  database: 'test_db',
  username: 'test_user',
  password: 'test_password',
  query: 'SELECT * FROM incidents WHERE updated_at > DATE_SUB(NOW(), INTERVAL 1 HOUR)',
  ssl: false,
};

export const sampleMssqlConfig: DatabaseConfig = {
  dbType: 'mssql',
  host: 'localhost',
  port: 1433,
  database: 'test_db',
  username: 'sa',
  password: 'TestPassword123!',
  query: 'SELECT TOP 100 * FROM incidents WHERE updated_at > DATEADD(hour, -1, GETDATE())',
  schema: 'dbo',
  ssl: false,
};

export const sampleOracleConfig: DatabaseConfig = {
  dbType: 'oracle',
  host: 'localhost',
  port: 1521,
  database: 'XEPDB1',
  username: 'test_admin',
  password: 'test_password_oracle',
  query: 'SELECT * FROM incidents WHERE updated_at > SYSDATE - INTERVAL 1 HOUR',
  schema: 'test_admin',
  ssl: false,
};

export const sampleWebServiceConfig: WebServiceConfig = {
  endpointUrl: 'https://api.example.com/data',
  serviceType: 'rest',
  authMethod: 'none',
  timeout: 30000,
};

export const sampleWebServiceWithAuthConfig: WebServiceConfig = {
  endpointUrl: 'https://api.example.com/protected',
  serviceType: 'rest',
  authMethod: 'bearer',
  credentials: {
    token: 'test-bearer-token',
  },
  timeout: 30000,
};

export const sampleEsriConfig: ESRIConfig = {
  serviceUrl: 'https://services.arcgis.com/layer/FeatureServer',
  layerId: 0,
  whereClause: '1=1',
  outFields: ['*'],
  spatialReference: 4326,
  pagingConfig: {
    pageSize: 1000,
    maxPages: 100,
  },
};

export const sampleEsriWithAuthConfig: ESRIConfig = {
  serviceUrl: 'https://services.arcgis.com/protected/FeatureServer',
  layerId: 0,
  credentials: {
    username: 'esri_user',
    password: 'esri_password',
  },
  pagingConfig: {
    pageSize: 500,
  },
};

export const sampleSftpConfig: FileLocationConfig = {
  locationType: 'sftp',
  host: 'sftp.example.com',
  port: 22,
  path: '/data/exports',
  fileNamingPattern: 'export_*.csv',
  credentials: {
    username: 'sftp_user',
    password: 'sftp_password',
  },
};

export const sampleS3Config: FileLocationConfig = {
  locationType: 's3',
  bucket: 'my-data-bucket',
  path: 'exports/',
  fileNamingPattern: '*.json',
  credentials: {
    accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
    secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    region: 'us-west-2',
  },
};

export const sampleAzureStorageConfig: FileLocationConfig = {
  locationType: 'azure_storage',
  container: 'data-container',
  path: 'exports/',
  fileNamingPattern: '*.parquet',
  credentials: {
    accountName: 'mystorageaccount',
    accountKey: 'base64encodedkey==',
  },
};

export const sampleScheduleConfig: ScheduleConfig = {
  intervalValue: 5,
  intervalUnit: 'minutes',
};

export const sampleHourlyScheduleConfig: ScheduleConfig = {
  intervalValue: 1,
  intervalUnit: 'hours',
};

export const sampleDailyScheduleConfig: ScheduleConfig = {
  time: '06:00',
  frequency: 'daily',
};

export const sampleWeeklyScheduleConfig: ScheduleConfig = {
  time: '02:00',
  frequency: 'weekly',
  dayOfWeek: 0, // Sunday
};

export const sampleMonthlyScheduleConfig: ScheduleConfig = {
  time: '03:00',
  frequency: 'monthly',
  dayOfMonth: 1,
};

// ===== Attribute Builders =====

type AttributeOverrides = Partial<{
  isActive: boolean;
  targetEntityType: 'incident' | undefined;
  shouldBatchEntities: boolean;
  profileName: string;
  scheduleType: 'interval' | 'specific_time' | 'one_time';
  scheduleConfig: ScheduleConfig;
  workflowId: string;
  scheduleId: string;
}>;

export function buildDatabaseProfileAttributes(
  tenantId: UUID,
  overrides: AttributeOverrides = {},
): IntegrationProfileAttributes {
  const baseAttributes = {
    tenantId,
    type: 'cloud_pull' as const,
    isActive: overrides.isActive ?? true,
    targetEntityType: overrides.targetEntityType ?? ('incident' as const),
    shouldBatchEntities: overrides.shouldBatchEntities ?? false,
    profileName: overrides.profileName ?? 'Test Database Profile',
    workflowId: overrides.workflowId,
    scheduleId: overrides.scheduleId,
  };

  const scheduleUnion =
    overrides.scheduleType === 'interval'
      ? { scheduleType: 'interval' as const, scheduleConfig: overrides.scheduleConfig ?? sampleScheduleConfig }
      : overrides.scheduleType === 'specific_time'
        ? { scheduleType: 'specific_time' as const, scheduleConfig: overrides.scheduleConfig ?? sampleDailyScheduleConfig }
        : overrides.scheduleType === 'one_time'
          ? { scheduleType: 'one_time' as const, scheduleConfig: overrides.scheduleConfig! }
          : {};

  return {
    ...baseAttributes,
    ...scheduleUnion,
    dataSourceType: 'database' as const,
    dataSourceConfig: sampleDbConfig,
  };
}

export function buildWebServiceProfileAttributes(
  tenantId: UUID,
  overrides: AttributeOverrides = {},
): IntegrationProfileAttributes {
  const baseAttributes = {
    tenantId,
    type: 'cloud_pull' as const,
    isActive: overrides.isActive ?? true,
    targetEntityType: overrides.targetEntityType ?? ('incident' as const),
    shouldBatchEntities: overrides.shouldBatchEntities ?? false,
    profileName: overrides.profileName ?? 'Test Web Service Profile',
    workflowId: overrides.workflowId,
    scheduleId: overrides.scheduleId,
  };

  const scheduleUnion =
    overrides.scheduleType === 'interval'
      ? { scheduleType: 'interval' as const, scheduleConfig: overrides.scheduleConfig ?? sampleScheduleConfig }
      : overrides.scheduleType === 'specific_time'
        ? { scheduleType: 'specific_time' as const, scheduleConfig: overrides.scheduleConfig ?? sampleDailyScheduleConfig }
        : overrides.scheduleType === 'one_time'
          ? { scheduleType: 'one_time' as const, scheduleConfig: overrides.scheduleConfig! }
          : {};

  return {
    ...baseAttributes,
    ...scheduleUnion,
    dataSourceType: 'web_service' as const,
    dataSourceConfig: sampleWebServiceConfig,
  };
}

export function buildEsriProfileAttributes(
  tenantId: UUID,
  overrides: AttributeOverrides = {},
): IntegrationProfileAttributes {
  const baseAttributes = {
    tenantId,
    type: 'cloud_pull' as const,
    isActive: overrides.isActive ?? true,
    targetEntityType: overrides.targetEntityType ?? ('incident' as const),
    shouldBatchEntities: overrides.shouldBatchEntities ?? false,
    profileName: overrides.profileName ?? 'Test ESRI Profile',
    workflowId: overrides.workflowId,
    scheduleId: overrides.scheduleId,
  };

  const scheduleUnion =
    overrides.scheduleType === 'interval'
      ? { scheduleType: 'interval' as const, scheduleConfig: overrides.scheduleConfig ?? sampleScheduleConfig }
      : overrides.scheduleType === 'specific_time'
        ? { scheduleType: 'specific_time' as const, scheduleConfig: overrides.scheduleConfig ?? sampleDailyScheduleConfig }
        : overrides.scheduleType === 'one_time'
          ? { scheduleType: 'one_time' as const, scheduleConfig: overrides.scheduleConfig! }
          : {};

  return {
    ...baseAttributes,
    ...scheduleUnion,
    dataSourceType: 'esri_service' as const,
    dataSourceConfig: sampleEsriConfig,
  };
}

export function buildFileLocationProfileAttributes(
  tenantId: UUID,
  overrides: AttributeOverrides = {},
  fileConfig: FileLocationConfig = sampleSftpConfig,
): IntegrationProfileAttributes {
  const baseAttributes = {
    tenantId,
    type: 'cloud_pull' as const,
    isActive: overrides.isActive ?? true,
    targetEntityType: overrides.targetEntityType ?? ('incident' as const),
    shouldBatchEntities: overrides.shouldBatchEntities ?? false,
    profileName: overrides.profileName ?? 'Test File Location Profile',
    workflowId: overrides.workflowId,
    scheduleId: overrides.scheduleId,
  };

  const scheduleUnion =
    overrides.scheduleType === 'interval'
      ? { scheduleType: 'interval' as const, scheduleConfig: overrides.scheduleConfig ?? sampleScheduleConfig }
      : overrides.scheduleType === 'specific_time'
        ? { scheduleType: 'specific_time' as const, scheduleConfig: overrides.scheduleConfig ?? sampleDailyScheduleConfig }
        : overrides.scheduleType === 'one_time'
          ? { scheduleType: 'one_time' as const, scheduleConfig: overrides.scheduleConfig! }
          : {};

  return {
    ...baseAttributes,
    ...scheduleUnion,
    dataSourceType: 'file_location' as const,
    dataSourceConfig: fileConfig,
  };
}

export function buildNoDataSourceProfileAttributes(
  tenantId: UUID,
  overrides: AttributeOverrides = {},
): IntegrationProfileAttributes {
  const baseAttributes = {
    tenantId,
    type: 'cloud_pull' as const,
    isActive: overrides.isActive ?? false,
    targetEntityType: overrides.targetEntityType ?? ('incident' as const),
    shouldBatchEntities: overrides.shouldBatchEntities ?? false,
    profileName: overrides.profileName ?? 'Test Profile (No Data Source)',
    workflowId: overrides.workflowId,
    scheduleId: overrides.scheduleId,
  };

  const scheduleUnion =
    overrides.scheduleType === 'interval'
      ? { scheduleType: 'interval' as const, scheduleConfig: overrides.scheduleConfig ?? sampleScheduleConfig }
      : overrides.scheduleType === 'specific_time'
        ? { scheduleType: 'specific_time' as const, scheduleConfig: overrides.scheduleConfig ?? sampleDailyScheduleConfig }
        : overrides.scheduleType === 'one_time'
          ? { scheduleType: 'one_time' as const, scheduleConfig: overrides.scheduleConfig! }
          : {};

  return {
    ...baseAttributes,
    ...scheduleUnion,
  };
}

// ===== Entity Metadata Builder =====

type MetadataOverrides = Partial<{
  id: UUID;
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
}>;

export function buildEntityMetadata(createdBy: UUID, overrides: MetadataOverrides = {}): EntityMetadata {
  const now = new Date();
  return {
    id: overrides.id ?? new UUID(),
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    createdBy,
    updatedBy: createdBy,
    isDeleted: overrides.isDeleted ?? false,
  };
}
