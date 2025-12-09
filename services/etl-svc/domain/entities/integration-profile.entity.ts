import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';
import { Value } from '@sinclair/typebox/value';
import {
  databaseConfigSchema,
  webServiceConfigSchema,
  esriConfigSchema,
  fileLocationConfigSchema,
  type DatabaseConfig,
  type WebServiceConfig,
  type ESRIConfig,
  type FileLocationConfig,
} from '@domain/schemas/data-source.schemas';
import {
  intervalScheduleConfigSchema,
  specificTimeScheduleConfigSchema,
  oneTimeScheduleConfigSchema,
  type ScheduleConfig,
  type ScheduleType,
} from '@domain/schemas/schedule.schemas';
import type { FieldMappingsConfig } from '@domain/schemas/field-mapping.schemas';
import type { DataSourceType } from '@domain/schemas/data-source.schemas';

export const INTEGRATION_PROFILE_TYPES = ['cloud_pull'] as const;
export type IntegrationProfileType = (typeof INTEGRATION_PROFILE_TYPES)[number];

export const TARGET_ENTITY_TYPES = ['incident'] as const;
export type TargetEntityType = (typeof TARGET_ENTITY_TYPES)[number];

// Re-export types from schemas for backward compatibility
export type { DataSourceType, ScheduleType };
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
 * Input type for data source updates.
 * Uses the same discriminated union types - ensures type safety without casting.
 */
export type DataSourceInput = DatabaseDataSource | WebServiceDataSource | ESRIDataSource | FileLocationDataSource;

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
 * Uses flat dataSourceType + dataSourceConfig fields matching the entity/DB structure.
 * Both fields are optional to support profiles without data source configured.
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
   * Validates data source configuration matches the type.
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

    // Build schedule union and validate if both are provided
    let scheduleUnion: ScheduleUnion = {};
     // Build schedule union and validate if both are provided
     let scheduleUnion: ScheduleUnion = {};
     if (input.scheduleType !== undefined || input.scheduleConfig !== undefined) {
       // Ensure both are provided together
       if (input.scheduleType === undefined || input.scheduleConfig === undefined) {
         throw new BadValueError('Both scheduleType and scheduleConfig must be provided together');
       }
       IntegrationProfile.validateScheduleConfig(input.scheduleType, input.scheduleConfig);
       scheduleUnion = { scheduleType: input.scheduleType, scheduleConfig: input.scheduleConfig };
     }

    // Validate data source configuration
    const dataSourceUnion = IntegrationProfile.validateAndBuildDataSource(input.dataSourceType, input.dataSourceConfig);

    const attributes: IntegrationProfileAttributes = {
      ...baseAttributes,
      ...scheduleUnion,
      ...dataSourceUnion,
    };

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

  updateType(type: IntegrationProfileType, userId: UUID): void {
    this.attributes.type = type;
    this.touch(userId);
  }

  updateTargetEntityType(targetEntityType: TargetEntityType | undefined, userId: UUID): void {
    this.attributes.targetEntityType = targetEntityType;
    this.touch(userId);
  }

  updateProfileName(profileName: string | undefined, userId: UUID): void {
    this.attributes.profileName = profileName;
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

  /**
   * Update schedule configuration.
   * Validates that the config matches the type using TypeBox schemas.
   */
  updateSchedule(scheduleType: ScheduleType, scheduleConfig: ScheduleConfig, userId: UUID): void {
    IntegrationProfile.validateScheduleConfig(scheduleType, scheduleConfig);
    this.attributes.scheduleType = scheduleType;
    this.attributes.scheduleConfig = scheduleConfig;
    this.touch(userId);
  }

  updateFieldMappings(fieldMappings: FieldMappingsConfig, userId: UUID): void {
    this.attributes.fieldMappings = fieldMappings;
    this.touch(userId);
  }

  /**
   * Validate that scheduleConfig matches scheduleType.
   * Throws BadValueError if validation fails.
   */
  private static validateScheduleConfig(scheduleType: ScheduleType, scheduleConfig: ScheduleConfig): void {
    switch (scheduleType) {
      case 'interval':
        if (!Value.Check(intervalScheduleConfigSchema, scheduleConfig)) {
          throw new BadValueError(
            `Invalid interval schedule configuration: ${[...Value.Errors(intervalScheduleConfigSchema, scheduleConfig)]
              .map(e => e.message)
              .join(', ')}`,
          );
        }
        break;
      case 'specific_time':
        if (!Value.Check(specificTimeScheduleConfigSchema, scheduleConfig)) {
          throw new BadValueError(
            `Invalid specific_time schedule configuration: ${[
              ...Value.Errors(specificTimeScheduleConfigSchema, scheduleConfig),
            ]
              .map(e => e.message)
              .join(', ')}`,
          );
        }
        break;
      case 'one_time':
        if (!Value.Check(oneTimeScheduleConfigSchema, scheduleConfig)) {
          throw new BadValueError(
            `Invalid one_time schedule configuration: ${[...Value.Errors(oneTimeScheduleConfigSchema, scheduleConfig)]
              .map(e => e.message)
              .join(', ')}`,
          );
        }
        break;
    }
  }

  /**
   * Validate that dataSourceConfig matches dataSourceType
   */
  private static validateAndBuildDataSource(
    dataSourceType: DataSourceType | undefined,
    dataSourceConfig: DataSourceConfig | undefined,
  ): DataSourceUnion {
    // If both are undefined, return empty data source
    if (dataSourceType === undefined && dataSourceConfig === undefined) {
      return {};
    }

    // If only one is provided, that's an error
    if (dataSourceType === undefined || dataSourceConfig === undefined) {
      throw new BadValueError('Both dataSourceType and dataSourceConfig must be provided together');
    }

    switch (dataSourceType) {
      case 'database':
        if (Value.Check(databaseConfigSchema, dataSourceConfig)) {
          return { dataSourceType, dataSourceConfig };
        }
        throw new BadValueError(
          `Invalid database configuration: ${[...Value.Errors(databaseConfigSchema, dataSourceConfig)]
            .map(e => e.message)
            .join(', ')}`,
        );
      case 'web_service':
        if (Value.Check(webServiceConfigSchema, dataSourceConfig)) {
          return { dataSourceType, dataSourceConfig };
        }
        throw new BadValueError(
          `Invalid web service configuration: ${[...Value.Errors(webServiceConfigSchema, dataSourceConfig)]
            .map(e => e.message)
            .join(', ')}`,
        );
      case 'esri_service':
        if (Value.Check(esriConfigSchema, dataSourceConfig)) {
          return { dataSourceType, dataSourceConfig };
        }
        throw new BadValueError(
          `Invalid ESRI service configuration: ${[...Value.Errors(esriConfigSchema, dataSourceConfig)]
            .map(e => e.message)
            .join(', ')}`,
        );
      case 'file_location':
        if (Value.Check(fileLocationConfigSchema, dataSourceConfig)) {
          return { dataSourceType, dataSourceConfig };
        }
        throw new BadValueError(
          `Invalid file location configuration: ${[...Value.Errors(fileLocationConfigSchema, dataSourceConfig)]
            .map(e => e.message)
            .join(', ')}`,
        );
    }
  }

  /**
   * Update data source configuration.
   * Validates that the config matches the type using TypeBox schemas.
   */
  updateDataSource(dataSourceType: DataSourceType, dataSourceConfig: DataSourceConfig, userId: UUID): void {
    const validated = IntegrationProfile.validateAndBuildDataSource(dataSourceType, dataSourceConfig);
    this.attributes.dataSourceType = validated.dataSourceType;
    this.attributes.dataSourceConfig = validated.dataSourceConfig;
    this.touch(userId);
  }

  /**
   * Generate workflow config input for Scheduler job based on this profile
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
