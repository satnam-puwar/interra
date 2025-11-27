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

export interface IntegrationProfileAttributes {
  tenantId: UUID;
  type: IntegrationProfileType;
  isActive: boolean;
  targetEntityType?: TargetEntityType | null;
  shouldBatchEntities: boolean;
  // For type=cloud_pull
  profileName?: string | null;
  dataSourceType?: DataSourceType | null;
  dbConfig?: DatabaseConfig | null;
  webServiceConfig?: WebServiceConfig | null;
  esriConfig?: ESRIConfig | null;
  fileLocationConfig?: FileLocationConfig | null;
  scheduleType?: ScheduleType | null;
  scheduleConfig?: ScheduleConfig | null;
  // Field mappings with transformations
  fieldMappings?: FieldMappingsConfig | null;
  // Workflow tracking - only store IDs, query status from Temporal
  temporalWorkflowId?: string | null;
  temporalScheduleId?: string | null;
}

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

  delete(userId: UUID): void {
    this.isDeleted = true;
    this.touch(userId);
  }

  setTemporalWorkflowId(workflowId: string, userId: UUID): void {
    this.attributes.temporalWorkflowId = workflowId;
    this.touch(userId);
  }

  setTemporalScheduleId(scheduleId: string, userId: UUID): void {
    this.attributes.temporalScheduleId = scheduleId;
    this.touch(userId);
  }

  updateCloudPullSchedule(scheduleType: ScheduleType, scheduleConfig: ScheduleConfig, userId: UUID): void {
    this.attributes.scheduleType = scheduleType;
    this.attributes.scheduleConfig = scheduleConfig;
    this.touch(userId);
  }

  updateFieldMappings(fieldMappings: FieldMappingsConfig, userId: UUID): void {
    this.attributes.fieldMappings = fieldMappings;
    this.touch(userId);
  }

  /**
   * Validate database configuration
   * Requirements: Must have either query OR storedProcedure
   */
  private static validateDatabaseConfig(config: DatabaseConfig): void {
    const hasQuery = config.query !== undefined && config.query !== null && config.query.trim().length > 0;
    const hasStoredProcedure =
      config.storedProcedure !== undefined &&
      config.storedProcedure !== null &&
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

  updateDataSourceConfig(
    dataSourceType: DataSourceType,
    config: DatabaseConfig | WebServiceConfig | ESRIConfig | FileLocationConfig,
    userId: UUID,
  ): void {
    // Validate configuration based on data source type
    switch (dataSourceType) {
      case 'database':
        IntegrationProfile.validateDatabaseConfig(config as DatabaseConfig);
        this.attributes.dbConfig = config as DatabaseConfig;
        break;
      case 'web_service':
        this.attributes.webServiceConfig = config as WebServiceConfig;
        break;
      case 'esri_service':
        this.attributes.esriConfig = config as ESRIConfig;
        break;
      case 'file_location':
        IntegrationProfile.validateFileLocationConfig(config as FileLocationConfig);
        this.attributes.fileLocationConfig = config as FileLocationConfig;
        break;
    }

    this.attributes.dataSourceType = dataSourceType;
    this.touch(userId);
  }

  /**
   * Generate workflow config input for Temporal job based on this profile
   */
  getWorkflowConfig(): Record<string, unknown> {
    // Validate data source type is set
    if (this.attributes.dataSourceType === null || this.attributes.dataSourceType === undefined) {
      throw new BadValueError(
        `Cannot generate workflow config for profile ${this.id.attributes.value}: dataSourceType is not set`,
      );
    }

    // Map to the correct config based on data source type
    let dataSourceConfig: Record<string, unknown> | null | undefined;
    let configFieldName: string;

    switch (this.attributes.dataSourceType) {
      case 'database':
        dataSourceConfig = this.attributes.dbConfig;
        configFieldName = 'dbConfig';
        break;
      case 'web_service':
        dataSourceConfig = this.attributes.webServiceConfig;
        configFieldName = 'webServiceConfig';
        break;
      case 'esri_service':
        dataSourceConfig = this.attributes.esriConfig;
        configFieldName = 'esriConfig';
        break;
      case 'file_location':
        dataSourceConfig = this.attributes.fileLocationConfig;
        configFieldName = 'fileLocationConfig';
        break;
    }

    // Validate that the config exists for the selected data source type
    if (!dataSourceConfig) {
      throw new BadValueError(
        `Cannot generate workflow config for profile ${this.id.attributes.value}: ${configFieldName} is not set for dataSourceType '${this.attributes.dataSourceType}'. Please update the profile with the required configuration before creating a schedule or triggering the workflow.`,
      );
    }

    return {
      profileId: this.id.attributes.value,
      profileType: this.attributes.type,
      tenantId: this.attributes.tenantId.attributes.value,
      targetEntityType: this.attributes.targetEntityType ?? null,
      shouldBatchEntities: this.attributes.shouldBatchEntities,
      profileName: this.attributes.profileName,
      dataSourceType: this.attributes.dataSourceType,
      dataSourceConfig,
      createdBy: this.updatedBy.attributes.value, // User who last updated the profile
      dbConfig: this.attributes.dbConfig ?? null,
      webServiceConfig: this.attributes.webServiceConfig ?? null,
      esriConfig: this.attributes.esriConfig ?? null,
      fileLocationConfig: this.attributes.fileLocationConfig ?? null,
      scheduleType: this.attributes.scheduleType ?? null,
      scheduleConfig: this.attributes.scheduleConfig ?? null,
      fieldMappings: this.attributes.fieldMappings ?? null,
    };
  }
}
