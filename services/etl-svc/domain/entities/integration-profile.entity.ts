import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export enum IntegrationProfileType {
  Configurable = 'configurable',
  Incidents = 'incidents',
}

export enum ConfigurableDestination {
  Incident = 'incident',
  MapObject = 'map_object',
  FireHydrant = 'fire_hydrant',
  BuildingPerimeter = 'building_perimeter',
}

export interface IntegrationProfileAttributes {
  tenantId: UUID;
  type: IntegrationProfileType;
  isActive: boolean;
  credentials: Record<string, unknown>; // includes secret key for webhooks
  // For type=configurable
  connectionSettings?: Record<string, unknown> | null;
  destination?: ConfigurableDestination | null;
  triggerIntervalSeconds?: number | null;
  triggerCronSchedule?: string | null;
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

  updateCredentials(credentials: Record<string, unknown>, userId: UUID): void {
    this.attributes.credentials = credentials;
    this.touch(userId);
  }

  updateConnectionSettings(settings: Record<string, unknown>, userId: UUID): void {
    this.attributes.connectionSettings = settings;
    this.touch(userId);
  }

  updateTriggerSchedule(
    intervalSeconds: number | null,
    cronSchedule: string | null,
    userId: UUID,
  ): void {
    this.attributes.triggerIntervalSeconds = intervalSeconds;
    this.attributes.triggerCronSchedule = cronSchedule;
    this.touch(userId);
  }

  /**
   * Generate workflow config input for Temporal job based on this profile
   */
  getWorkflowConfig(): Record<string, unknown> {
    const baseConfig: Record<string, unknown> = {
      profileId: this.id.attributes.value,
      profileType: this.attributes.type,
      tenantId: this.attributes.tenantId.attributes.value,
      credentials: this.attributes.credentials,
    };

    if (this.attributes.type === IntegrationProfileType.Configurable) {
      return {
        ...baseConfig,
        connectionSettings: this.attributes.connectionSettings,
        destination: this.attributes.destination,
        triggerIntervalSeconds: this.attributes.triggerIntervalSeconds,
        triggerCronSchedule: this.attributes.triggerCronSchedule,
      };
    }

    if (this.attributes.type === IntegrationProfileType.Incidents) {
      return {
        ...baseConfig,
        sourceUrl: this.attributes.connectionSettings?.sourceUrl,
      };
    }

    return baseConfig;
  }
}
