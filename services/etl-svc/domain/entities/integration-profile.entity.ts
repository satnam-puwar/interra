import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';
import { Value } from '@sinclair/typebox/value';
import {
  databaseConfigSchema,
  fileLocationConfigSchema,
  webServiceConfigSchema,
  esriConfigSchema,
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
export type DatabaseDataSource = {
  dataSourceType: 'database';
  dataSourceConfig: DatabaseConfig;
};

export type WebServiceDataSource = {
  dataSourceType: 'web_service';
  dataSourceConfig: WebServiceConfig;
};

export type ESRIDataSource = {
  dataSourceType: 'esri_service';
  dataSourceConfig: ESRIConfig;
};

export type FileLocationDataSource = {
  dataSourceType: 'file_location';
  dataSourceConfig: FileLocationConfig;
};

export type NoDataSource = {
  dataSourceType?: undefined;
  dataSourceConfig?: undefined;
};

export type DataSourceUnion =
  | DatabaseDataSource
  | WebServiceDataSource
  | ESRIDataSource
  | FileLocationDataSource
  | NoDataSource;

/**
 * Simple input type for data source (not a discriminated union).
 * Used by use cases to pass data from validated HTTP requests.
 * Entity validates that config matches type at runtime.
 */
export type DataSourceInput = {
  dataSourceType: DataSourceType;
  dataSourceConfig: DataSourceConfig;
};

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

/**
 * Input type for creating integration profiles.
 * Uses simple types - entity validates and narrows at runtime using TypeBox.
 * dataSourceType and dataSourceConfig are optional for backward compatibility with legacy data.
 */
export interface IntegrationProfileCreateInput {
  tenantId: UUID;
  type: IntegrationProfileType;
  isActive?: boolean | undefined;
  targetEntityType?: TargetEntityType | undefined;
  profileName?: string | undefined;
  dataSourceType?: DataSourceType | undefined;
  dataSourceConfig?: DataSourceConfig | undefined;
  scheduleType?: ScheduleType | undefined;
  scheduleConfig?: ScheduleConfig | undefined;
  fieldMappings?: FieldMappingsConfig | undefined;
  // These are typically set via entity methods but needed for repository reconstruction
  workflowId?: string | undefined;
  scheduleId?: string | undefined;
}

export class IntegrationProfile extends Entity<IntegrationProfileAttributes> {
  /**
   * Create an integration profile.
   * Validates data source configuration at runtime using TypeBox type guards.
   */
  static create(input: IntegrationProfileCreateInput, entityMetadata: EntityMetadata): IntegrationProfile {
    // Build base attributes
    const baseAttributes: IntegrationProfileBaseAttributes = {
      tenantId: input.tenantId,
      type: input.type,
      isActive: input.isActive ?? false,
      targetEntityType: input.targetEntityType,
      profileName: input.profileName,
      fieldMappings: input.fieldMappings,
      workflowId: input.workflowId,
      scheduleId: input.scheduleId,
    };

    // Build schedule union
    const scheduleUnion: ScheduleUnion =
      input.scheduleType !== undefined && input.scheduleConfig !== undefined
        ? { scheduleType: input.scheduleType, scheduleConfig: input.scheduleConfig }
        : {};

    // Build data source union using TypeBox type guards (no casting)
    const dataSourceUnion = IntegrationProfile.buildDataSourceUnion(input.dataSourceType, input.dataSourceConfig);

    const attributes: IntegrationProfileAttributes = {
      ...baseAttributes,
      ...scheduleUnion,
      ...dataSourceUnion,
    };

    return new IntegrationProfile(attributes, entityMetadata);
  }

  /**
   * Build a properly typed data source union using TypeBox type guards.
   * Validates that config matches type and returns the correctly typed union.
   * Returns empty object (NoDataSource) if type/config not provided.
   * Throws BadValueError if validation fails.
   */
  private static buildDataSourceUnion(
    dataSourceType: DataSourceType | undefined,
    dataSourceConfig: DataSourceConfig | undefined,
  ): DataSourceUnion {
    // Handle no data source case
    if (dataSourceType === undefined || dataSourceConfig === undefined) {
      return {};
    }

    switch (dataSourceType) {
      case 'database':
        if (Value.Check(databaseConfigSchema, dataSourceConfig)) {
          return { dataSourceType: 'database', dataSourceConfig };
        }
        throw new BadValueError(
          `Invalid Database configuration: ${[...Value.Errors(databaseConfigSchema, dataSourceConfig)].map(e => e.message).join(', ')}`,
        );

      case 'web_service':
        if (Value.Check(webServiceConfigSchema, dataSourceConfig)) {
          return { dataSourceType: 'web_service', dataSourceConfig };
        }
        throw new BadValueError(
          `Invalid Web Service configuration: ${[...Value.Errors(webServiceConfigSchema, dataSourceConfig)].map(e => e.message).join(', ')}`,
        );

      case 'esri_service':
        if (Value.Check(esriConfigSchema, dataSourceConfig)) {
          return { dataSourceType: 'esri_service', dataSourceConfig };
        }
        throw new BadValueError(
          `Invalid ESRI Service configuration: ${[...Value.Errors(esriConfigSchema, dataSourceConfig)].map(e => e.message).join(', ')}`,
        );

      case 'file_location':
        if (Value.Check(fileLocationConfigSchema, dataSourceConfig)) {
          return { dataSourceType: 'file_location', dataSourceConfig };
        }
        throw new BadValueError(
          `Invalid File Location configuration: ${[...Value.Errors(fileLocationConfigSchema, dataSourceConfig)].map(e => e.message).join(', ')}`,
        );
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

  /**
   * Update data source configuration.
   * Validates at runtime that dataSourceConfig matches dataSourceType using TypeBox.
   */
  updateDataSource(input: DataSourceInput, userId: UUID): void {
    const dataSourceUnion = IntegrationProfile.buildDataSourceUnion(input.dataSourceType, input.dataSourceConfig);
    this.attributes.dataSourceType = dataSourceUnion.dataSourceType;
    this.attributes.dataSourceConfig = dataSourceUnion.dataSourceConfig;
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
