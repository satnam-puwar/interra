import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';
import { Value } from '@sinclair/typebox/value';
import {
  databaseConfigSchema,
  fileLocationConfigSchema,
  type DatabaseConfig,
  type WebServiceConfig,
  type ESRIConfig,
  type FileLocationConfig,
} from '@domain/schemas/data-source.schemas';
import type { ScheduleConfig } from '@domain/schemas/configuration.schemas';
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

// Union type for any data source config
export type DataSourceConfig = DatabaseConfig | WebServiceConfig | ESRIConfig | FileLocationConfig;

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
    // Validate data source configuration if provided
    if (attributes.dataSourceType !== undefined) {
      IntegrationProfile.validateDataSourceConfig(attributes.dataSourceType, attributes.dataSourceConfig);
    }

    return new IntegrationProfile(attributes, entityMetadata);
  }

  /**
   * Validate data source configuration using TypeBox schemas.
   * Throws BadValueError if validation fails.
   */
  private static validateDataSourceConfig(dataSourceType: DataSourceType, dataSourceConfig: DataSourceConfig): void {
    switch (dataSourceType) {
      case 'database':
        if (!Value.Check(databaseConfigSchema, dataSourceConfig)) {
          const errors = [...Value.Errors(databaseConfigSchema, dataSourceConfig)];
          throw new BadValueError(`Invalid Database configuration: ${errors.map(e => e.message).join(', ')}`);
        }
        break;
      case 'file_location':
        if (!Value.Check(fileLocationConfigSchema, dataSourceConfig)) {
          const errors = [...Value.Errors(fileLocationConfigSchema, dataSourceConfig)];
          throw new BadValueError(`Invalid File Location configuration: ${errors.map(e => e.message).join(', ')}`);
        }
        break;
      case 'web_service':
      case 'esri_service':
        // TypeBox validation happens at HTTP layer for these types
        break;
    }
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
    this.attributes.scheduleType = scheduleType;
    this.attributes.scheduleConfig = scheduleConfig;
    this.touch(userId);
  }

  updateFieldMappings(fieldMappings: FieldMappingsConfig, userId: UUID): void {
    this.attributes.fieldMappings = fieldMappings;
    this.touch(userId);
  }

  updateDataSource(dataSource: Exclude<DataSourceUnion, NoDataSource>, userId: UUID): void {
    // Validate configuration using TypeBox schemas
    IntegrationProfile.validateDataSourceConfig(dataSource.dataSourceType, dataSource.dataSourceConfig);

    // Update the discriminated union fields
    this.attributes.dataSourceType = dataSource.dataSourceType;
    this.attributes.dataSourceConfig = dataSource.dataSourceConfig;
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
    const { dataSourceConfig } = this.attributes;

    return {
      profileId: this.id.attributes.value,
      profileType: this.attributes.type,
      tenantId: this.attributes.tenantId.attributes.value,
      targetEntityType: this.attributes.targetEntityType,
      profileName: this.attributes.profileName,
      dataSourceType: this.attributes.dataSourceType,
      dataSourceConfig,
      scheduleType: this.attributes.scheduleType,
      scheduleConfig: this.attributes.scheduleConfig,
      fieldMappings: this.attributes.fieldMappings,
    };
  }
}
