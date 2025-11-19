import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { Match } from 'effect';

export enum IntegrationProfileType {
  CloudPull = 'cloud_pull',
}

export enum DestinationService {
  Cad = 'cad',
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

export interface DatabaseConfig {
  version?: 1;
  dbType: 'postgresql' | 'mysql' | 'mssql' | 'oracle';
  host: string;
  port: number;
  database: string;
  username: string;
  password: string; // Will be encrypted
  query?: string;
  storedProcedure?: string;
}

export interface WebServiceConfig {
  version?: 1;
  endpointUrl: string;
  serviceType: 'soap' | 'rest';
  authMethod: 'none' | 'basic' | 'bearer' | 'apiKey';
  credentials?: {
    version?: 1;
    username?: string;
    password?: string; // Will be encrypted
    token?: string; // Will be encrypted
    apiKey?: string; // Will be encrypted
    apiKeyHeader?: string;
  };
  queryParams?: Record<string, string>;
  requestBody?: string;
}

export interface ESRIServiceConfig {
  version?: 1;
  endpointUrl: string;
  authMethod: 'none' | 'token' | 'oauth';
  credentials?: {
    version?: 1;
    username?: string;
    password?: string; // Will be encrypted
    clientId?: string;
    clientSecret?: string; // Will be encrypted
  };
  queryParams?: Record<string, string>;
  pagingConfig?: {
    version?: 1;
    pageSize: number;
    maxPages?: number;
  };
}

export interface FileLocationConfig {
  version?: 1;
  locationType: 'sftp' | 's3' | 'azure_storage';
  host?: string; // For SFTP
  path: string;
  credentials: {
    version?: 1;
    // SFTP
    username?: string;
    password?: string; // Will be encrypted
    privateKey?: string; // Will be encrypted
    // S3
    accessKeyId?: string;
    secretAccessKey?: string; // Will be encrypted
    region?: string;
    bucket?: string;
    // Azure Storage
    connectionString?: string; // Will be encrypted
    containerName?: string;
  };
  fileNamingPattern: string;
}

export interface ScheduleConfig {
  version?: 1;
  // For interval type
  intervalValue?: number;
  intervalUnit?: 'minutes' | 'hours';
  // For specific_time type
  time?: string; // HH:mm format
  frequency?: 'daily' | 'weekly' | 'monthly';
  dayOfWeek?: number; // 0-6 for weekly
  dayOfMonth?: number; // 1-31 for monthly
  // For one_time type
  scheduledAt?: Date;
}

export type WorkflowStatus = 'active' | 'paused' | 'failed';

export interface IntegrationProfileAttributes {
  tenantId: UUID;
  type: IntegrationProfileType;
  isActive: boolean;
  credentials: Record<string, unknown>; // includes secret key for webhooks
  destinationService?: DestinationService | null;
  // For type=cloud_pull
  profileName?: string | null;
  dataSourceType?: DataSourceType | null;
  dbConfig?: DatabaseConfig | null;
  webServiceConfig?: WebServiceConfig | null;
  esriConfig?: ESRIServiceConfig | null;
  fileLocationConfig?: FileLocationConfig | null;
  scheduleType?: ScheduleType | null;
  scheduleConfig?: ScheduleConfig | null;
  // Workflow tracking (replaces WorkflowConfig entity)
  temporalWorkflowId?: string | null;
  temporalScheduleId?: string | null;
  workflowStatus?: WorkflowStatus | null;
  lastRunAt?: Date | null;
  nextRunAt?: Date | null;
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

  setWorkflowStatus(status: WorkflowStatus, userId: UUID): void {
    this.attributes.workflowStatus = status;
    this.touch(userId);
  }

  markWorkflowRun(userId: UUID): void {
    this.attributes.lastRunAt = new Date();
    this.touch(userId);
  }

  updateCredentials(credentials: Record<string, unknown>, userId: UUID): void {
    this.attributes.credentials = credentials;
    this.touch(userId);
  }

  updateCloudPullSchedule(scheduleType: ScheduleType, scheduleConfig: ScheduleConfig, userId: UUID): void {
    this.attributes.scheduleType = scheduleType;
    this.attributes.scheduleConfig = scheduleConfig;
    this.touch(userId);
  }

  updateDataSourceConfig(
    dataSourceType: DataSourceType,
    config: DatabaseConfig | WebServiceConfig | ESRIServiceConfig | FileLocationConfig,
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
        this.attributes.esriConfig = config as ESRIServiceConfig;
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
    // Determine entity type based on destination service or use default
    // For CAD service, default to map_object; extend this logic as needed
    const entityType = this.attributes.destinationService === DestinationService.Cad 
      ? 'map_object' 
      : 'map_object'; // Default fallback

    return {
      profileId: this.id.attributes.value,
      profileType: this.attributes.type,
      tenantId: this.attributes.tenantId.attributes.value,
      credentials: this.attributes.credentials,
      destinationService: this.attributes.destinationService,
      profileName: this.attributes.profileName,
      dataSourceType: this.attributes.dataSourceType,
      entityType, // Entity type for warehouse storage
      dbConfig: this.attributes.dbConfig,
      webServiceConfig: this.attributes.webServiceConfig,
      esriConfig: this.attributes.esriConfig,
      fileLocationConfig: this.attributes.fileLocationConfig,
      scheduleType: this.attributes.scheduleType,
      scheduleConfig: this.attributes.scheduleConfig,
    };
  }
}
