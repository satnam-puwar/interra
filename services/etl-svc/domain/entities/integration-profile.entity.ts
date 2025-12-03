import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';
import type {
  DatabaseConfig,
  WebServiceConfig,
  ESRIConfig,
  FileLocationConfig,
  ScheduleConfig,
} from '@domain/schemas/configuration.schemas';
import type { FieldMappingsConfig } from '@domain/schemas/field-mapping.schemas';

export const INTEGRATION_PROFILE_TYPES = ['cloud_pull'] as const;
export type IntegrationProfileType = (typeof INTEGRATION_PROFILE_TYPES)[number];

export const TARGET_ENTITY_TYPES = ['incident'] as const;
export type TargetEntityType = (typeof TARGET_ENTITY_TYPES)[number];

export const DATA_SOURCE_TYPES = ['database', 'web_service', 'esri_service', 'file_location'] as const;
export type DataSourceType = (typeof DATA_SOURCE_TYPES)[number];

export const SCHEDULE_TYPES = ['interval', 'specific_time', 'one_time'] as const;
export type ScheduleType = (typeof SCHEDULE_TYPES)[number];

// Re-export types from schemas for backward compatibility
export type { DatabaseConfig, WebServiceConfig, ESRIConfig, FileLocationConfig, ScheduleConfig };

// Discriminated union for data source configuration
type DatabaseDataSource = {
  dataSourceType: 'database';
  dataSourceConfig: DatabaseConfig;
};

type WebServiceDataSource = {
  dataSourceType: 'web_service';
  dataSourceConfig: WebServiceConfig;
};

type ESRIDataSource = {
  dataSourceType: 'esri_service';
  dataSourceConfig: ESRIConfig;
};

type FileLocationDataSource = {
  dataSourceType: 'file_location';
  dataSourceConfig: FileLocationConfig;
};

type NoDataSource = {
  dataSourceType?: undefined;
  dataSourceConfig?: undefined;
};

export type DataSourceUnion =
  | DatabaseDataSource
  | WebServiceDataSource
  | ESRIDataSource
  | FileLocationDataSource
  | NoDataSource;

// Discriminated union for schedule configuration
type IntervalSchedule = {
  scheduleType: 'interval';
  scheduleConfig: ScheduleConfig;
};

type SpecificTimeSchedule = {
  scheduleType: 'specific_time';
  scheduleConfig: ScheduleConfig;
};

type OneTimeSchedule = {
  scheduleType: 'one_time';
  scheduleConfig: ScheduleConfig;
};

type NoSchedule = {
  scheduleType?: undefined;
  scheduleConfig?: undefined;
};

export type ScheduleUnion = IntervalSchedule | SpecificTimeSchedule | OneTimeSchedule | NoSchedule;

// Base attributes without discriminated unions
interface IntegrationProfileBaseAttributes {
  tenantId: UUID;
  type: IntegrationProfileType;
  isActive: boolean;
  targetEntityType?: TargetEntityType | undefined;
  shouldBatchEntities: boolean;
  // For type=cloud_pull
  profileName?: string | undefined;
  // Field mappings with transformations
  fieldMappings?: FieldMappingsConfig | undefined;
  // Workflow tracking - only store IDs, query status from Temporal
  workflowId?: string | undefined;
  scheduleId?: string | undefined;
}

// Combine base attributes with discriminated unions
export type IntegrationProfileAttributes = IntegrationProfileBaseAttributes & DataSourceUnion & ScheduleUnion;

export class IntegrationProfile extends Entity<IntegrationProfileAttributes> {
  static create(attributes: IntegrationProfileAttributes, entityMetadata: EntityMetadata): IntegrationProfile {
    return new IntegrationProfile(attributes, entityMetadata);
  }

  activate(userId: UUID): void {
    this.attributes.isActive = true;
    this.touch(userId);
  }

  deactivate(userId: UUID): void {
    this.attributes.isActive = false;
    this.touch(userId);
  }

  setWorkflowId(workflowId: string, userId: UUID): void {
    this.attributes.workflowId = workflowId;
    this.touch(userId);
  }

  setScheduleId(scheduleId: string, userId: UUID): void {
    this.attributes.scheduleId = scheduleId;
    this.touch(userId);
  }

  updateSchedule(scheduleType: ScheduleType, scheduleConfig: ScheduleConfig, userId: UUID): void {
    // Use type assertion to update the discriminated union
    (
      this.attributes as IntegrationProfileBaseAttributes & {
        scheduleType: ScheduleType;
        scheduleConfig: ScheduleConfig;
      }
    ).scheduleType = scheduleType;
    (
      this.attributes as IntegrationProfileBaseAttributes & {
        scheduleType: ScheduleType;
        scheduleConfig: ScheduleConfig;
      }
    ).scheduleConfig = scheduleConfig;
    this.touch(userId);
  }

  updateFieldMappings(fieldMappings: FieldMappingsConfig, userId: UUID): void {
    this.attributes.fieldMappings = fieldMappings;
    this.touch(userId);
  }

  /**
   * Validate database configuration
   * Requirements: Must have either a non-empty query OR storedProcedure
   */
  private static validateDatabaseConfig(config: DatabaseConfig): void {
    const hasQuery = 'query' in config && typeof config.query === 'string' && config.query.trim().length > 0;
    const hasStoredProcedure =
      'storedProcedure' in config &&
      typeof config.storedProcedure === 'string' &&
      config.storedProcedure.trim().length > 0;

    if (!hasQuery && !hasStoredProcedure) {
      throw new BadValueError('Invalid Database configuration: Either "query" or "storedProcedure" must be provided');
    }
  }

  /**
   * Validate file location configuration
   * Requirements: Must have fileNamingPattern
   */
  private static validateFileLocationConfig(config: FileLocationConfig): void {
    if (!config.fileNamingPattern?.trim()) {
      throw new BadValueError(
        'Invalid File Location configuration: "fileNamingPattern" is required (e.g., "*.csv", "data_*.json")',
      );
    }
  }

  updateDataSource(dataSource: Exclude<DataSourceUnion, NoDataSource>, userId: UUID): void {
    // Validate configuration based on data source type
    switch (dataSource.dataSourceType) {
      case 'database':
        IntegrationProfile.validateDatabaseConfig(dataSource.dataSourceConfig);
        break;
      case 'file_location':
        IntegrationProfile.validateFileLocationConfig(dataSource.dataSourceConfig);
        break;
      case 'web_service':
      case 'esri_service':
        // No additional validation needed for these types
        break;
    }

    // Update the discriminated union fields
    (this.attributes as IntegrationProfileBaseAttributes & typeof dataSource).dataSourceType =
      dataSource.dataSourceType;
    (this.attributes as IntegrationProfileBaseAttributes & typeof dataSource).dataSourceConfig =
      dataSource.dataSourceConfig;
    this.touch(userId);
  }

  /**
   * Generate workflow config input for Temporal job based on this profile
   */
  getWorkflowConfig(): Record<string, unknown> {
    // Validate data source type is set
    if (this.attributes.dataSourceType === undefined) {
      throw new BadValueError(
        `Cannot generate workflow config for profile ${this.id.attributes.value}: dataSourceType is not set`,
      );
    }

    // TypeScript now knows dataSourceConfig is defined when dataSourceType is defined
    const { dataSourceConfig } = this.attributes;

    return {
      profileId: this.id.attributes.value,
      profileType: this.attributes.type,
      tenantId: this.attributes.tenantId.attributes.value,
      targetEntityType: this.attributes.targetEntityType,
      shouldBatchEntities: this.attributes.shouldBatchEntities,
      profileName: this.attributes.profileName,
      dataSourceType: this.attributes.dataSourceType,
      dataSourceConfig,
      scheduleType: this.attributes.scheduleType,
      scheduleConfig: this.attributes.scheduleConfig,
      fieldMappings: this.attributes.fieldMappings,
    };
  }
}
