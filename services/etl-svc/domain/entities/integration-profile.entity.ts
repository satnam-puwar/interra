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
export type {
  DatabaseConfig,
  WebServiceConfig,
  ESRIConfig,
  FileLocationConfig,
  ScheduleConfig,
};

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
  static create(
    attributes: IntegrationProfileAttributes,
    entityMetadata: EntityMetadata,
  ): IntegrationProfile {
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

  updateDataSourceConfig(
    dataSourceType: DataSourceType,
    config: DatabaseConfig | WebServiceConfig | ESRIConfig | FileLocationConfig,
    userId: UUID,
  ): void {
    this.attributes.dataSourceType = dataSourceType;
    
    switch (dataSourceType) {
      case DataSourceType.Database:
        this.attributes.dbConfig = config as DatabaseConfig;
        break;
      case DataSourceType.WebService:
        this.attributes.webServiceConfig = config as WebServiceConfig;
        break;
      case DataSourceType.ESRIService:
        this.attributes.esriConfig = config as ESRIConfig;
        break;
      case DataSourceType.FileLocation:
        this.attributes.fileLocationConfig = config as FileLocationConfig;
        break;
      default:
        throw new Error(`Unknown data source type: ${dataSourceType}`);
    }
    
    this.touch(userId);
  }

  /**
   * Generate workflow config input for Temporal job based on this profile
   */
  getWorkflowConfig(): Record<string, unknown> {
    // Map to the correct config based on data source type
    let dataSourceConfig: Record<string, unknown> | null | undefined;
    
    switch (this.attributes.dataSourceType) {
      case DataSourceType.Database:
        dataSourceConfig = this.attributes.dbConfig;
        break;
      case DataSourceType.WebService:
        dataSourceConfig = this.attributes.webServiceConfig;
        break;
      case DataSourceType.ESRIService:
        dataSourceConfig = this.attributes.esriConfig;
        break;
      case DataSourceType.FileLocation:
        dataSourceConfig = this.attributes.fileLocationConfig;
        break;
    }

    return {
      profileId: this.id.attributes.value,
      profileName: this.attributes.profileName,
      dataSourceType: this.attributes.dataSourceType,
      dataSourceConfig,
    };
  }
}
