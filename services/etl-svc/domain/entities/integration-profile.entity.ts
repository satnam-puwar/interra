import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { Match } from 'effect';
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
    Match.value(dataSourceType).pipe(
      Match.when(DataSourceType.Database, () => {
        this.attributes.dbConfig = config as DatabaseConfig;
      }),
      Match.when(DataSourceType.WebService, () => {
        this.attributes.webServiceConfig = config as WebServiceConfig;
      }),
      Match.when(DataSourceType.ESRIService, () => {
        this.attributes.esriConfig = config as ESRIConfig;
      }),
      Match.when(DataSourceType.FileLocation, () => {
        this.attributes.fileLocationConfig = config as FileLocationConfig;
      }),
      Match.exhaustive
    );
    this.touch(userId);
  }

  /**
   * Generate workflow config input for Temporal job based on this profile
   */
  getWorkflowConfig(): Record<string, unknown> {
    return {
      profileId: this.id.attributes.value,
      profileType: this.attributes.type,
      tenantId: this.attributes.tenantId.attributes.value,
      destinationService: this.attributes.destinationService,
      profileName: this.attributes.profileName,
      dataSourceType: this.attributes.dataSourceType,
      dbConfig: this.attributes.dbConfig,
      webServiceConfig: this.attributes.webServiceConfig,
      esriConfig: this.attributes.esriConfig,
      fileLocationConfig: this.attributes.fileLocationConfig,
      scheduleType: this.attributes.scheduleType,
      scheduleConfig: this.attributes.scheduleConfig,
    };
  }
}
