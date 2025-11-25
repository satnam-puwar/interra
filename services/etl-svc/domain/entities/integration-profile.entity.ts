import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  DatabaseConfig,
  WebServiceConfig,
  ESRIConfig,
  FileLocationConfig,
  ScheduleConfig,
} from '@domain/schemas/configuration.schemas';

export enum IntegrationProfileType {
  CloudPull = 'cloud_pull',
}

export enum DestinationService {
  Cad = 'cad',
  Attachment = 'attachment',
  Incident = 'incident',
}

export enum DataSourceType {
  Database = 'database',
  WebService = 'web_service',
  ESRIService = 'esri_service',
  FileLocation = 'file_location',
}

export enum ScheduleType {
  Interval = 'interval',
  SpecificTime = 'specific_time',
  OneTime = 'one_time',
}

// Re-export types from schemas for backward compatibility
export type { DatabaseConfig, WebServiceConfig, ESRIConfig, FileLocationConfig, ScheduleConfig };

export interface IntegrationProfileAttributes {
  tenantId: UUID;
  type: IntegrationProfileType;
  isActive: boolean;
  destinationService?: DestinationService | null;
  // For type=cloud_pull
  profileName?: string | null;
  dataSourceType?: DataSourceType | null;
  dbConfig?: DatabaseConfig | null;
  webServiceConfig?: WebServiceConfig | null;
  esriConfig?: ESRIConfig | null;
  fileLocationConfig?: FileLocationConfig | null;
  scheduleType?: ScheduleType | null;
  scheduleConfig?: ScheduleConfig | null;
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
      throw new Error('Invalid Database configuration: Either "query" or "storedProcedure" must be provided');
    }
  }

  /**
   * Validate file location configuration
   * Requirements: Must have fileNamingPattern
   */
  private static validateFileLocationConfig(config: FileLocationConfig): void {
    const hasfileNamingPattern =
      config.fileNamingPattern !== undefined &&
      config.fileNamingPattern !== null &&
      config.fileNamingPattern.trim().length > 0;

    if (!hasfileNamingPattern) {
      throw new Error(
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
      case DataSourceType.Database:
        IntegrationProfile.validateDatabaseConfig(config as DatabaseConfig);
        this.attributes.dbConfig = config as DatabaseConfig;
        break;
      case DataSourceType.WebService:
        this.attributes.webServiceConfig = config as WebServiceConfig;
        break;
      case DataSourceType.ESRIService:
        this.attributes.esriConfig = config as ESRIConfig;
        break;
      case DataSourceType.FileLocation:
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
      throw new Error(
        `Cannot generate workflow config for profile ${this.id.attributes.value}: dataSourceType is not set`,
      );
    }

    // Map to the correct config based on data source type
    let dataSourceConfig: Record<string, unknown> | null | undefined;
    let configFieldName: string;

    switch (this.attributes.dataSourceType) {
      case DataSourceType.Database:
        dataSourceConfig = this.attributes.dbConfig;
        configFieldName = 'dbConfig';
        break;
      case DataSourceType.WebService:
        dataSourceConfig = this.attributes.webServiceConfig;
        configFieldName = 'webServiceConfig';
        break;
      case DataSourceType.ESRIService:
        // Map esriConfig fields to match activity expectations
        if (this.attributes.esriConfig) {
          const { serviceUrl, credentials, whereClause, outFields, pagingConfig, layerId } = this.attributes.esriConfig;

          // Build query params from ESRI-specific fields
          const queryParams: Record<string, string> = {};
          if (whereClause !== undefined && whereClause !== null && whereClause !== '') {
            queryParams.where = whereClause;
          }
          if (outFields && outFields.length > 0) {
            queryParams.outFields = outFields.join(',');
          }
          if (layerId !== undefined) {
            queryParams.layerId = String(layerId);
          }

          dataSourceConfig = {
            endpointUrl: serviceUrl, // Map serviceUrl to endpointUrl
            authMethod: credentials?.username !== undefined ? 'token' : 'none',
            credentials: credentials ?? undefined,
            queryParams: Object.keys(queryParams).length > 0 ? queryParams : undefined,
            pagingConfig: pagingConfig ?? undefined,
          };
        } else {
          dataSourceConfig = null;
        }
        configFieldName = 'esriConfig';
        break;
      case DataSourceType.FileLocation:
        dataSourceConfig = this.attributes.fileLocationConfig;
        configFieldName = 'fileLocationConfig';
        break;
    }

    // Validate that the config exists for the selected data source type
    if (!dataSourceConfig) {
      throw new Error(
        `Cannot generate workflow config for profile ${this.id.attributes.value}: ${configFieldName} is not set for dataSourceType '${this.attributes.dataSourceType}'. Please update the profile with the required configuration before creating a schedule or triggering the workflow.`,
      );
    }

    return {
      profileId: this.id.attributes.value,
      profileType: this.attributes.type,
      tenantId: this.attributes.tenantId.attributes.value,
      destinationService: this.attributes.destinationService ?? null,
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
    };
  }
}
