import { BadValueError } from '@intterra/errors';
import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface EventTypeAttributes {
  tenantId: UUID;
  service: string;
  eventType: string;
  description: string;
  schemaVersion: string;
  jsonSchema?: Record<string, unknown> | null;
  isActive: boolean;
}

export class EventType extends Entity<EventTypeAttributes> {
  static create(
    attributes: {
      tenantId: UUID;
      service: string;
      eventType: string;
      description: string;
      schemaVersion: string;
      jsonSchema?: Record<string, unknown> | null;
      isActive?: boolean;
    },
    entityMetadata: EntityMetadata,
  ): EventType {
    if (attributes.service.trim().length === 0) {
      throw new BadValueError('service cannot be empty');
    }

    if (attributes.eventType.trim().length === 0) {
      throw new BadValueError('eventType cannot be empty');
    }

    if (attributes.description.trim().length === 0) {
      throw new BadValueError('description cannot be empty');
    }

    if (attributes.schemaVersion.trim().length === 0) {
      throw new BadValueError('schemaVersion cannot be empty');
    }

    return new EventType(
      {
        ...attributes,
        isActive: attributes.isActive ?? true,
        jsonSchema: attributes.jsonSchema ?? null,
      },
      entityMetadata,
    );
  }

  updateDescription(newDescription: string, actorId: UUID): void {
    if (newDescription.trim().length === 0) {
      throw new BadValueError('description cannot be empty');
    }
    this.attributes.description = newDescription;
    this.touch(actorId);
  }

  updateSchema(schemaVersion: string, jsonSchema: Record<string, unknown> | null, actorId: UUID): void {
    if (schemaVersion.trim().length === 0) {
      throw new BadValueError('schemaVersion cannot be empty');
    }
    this.attributes.schemaVersion = schemaVersion;
    this.attributes.jsonSchema = jsonSchema;
    this.touch(actorId);
  }

  deactivate(actorId: UUID): void {
    this.attributes.isActive = false;
    this.touch(actorId);
  }

  activate(actorId: UUID): void {
    this.attributes.isActive = true;
    this.touch(actorId);
  }
}

export interface CreateEventTypeRequest {
  tenantId: UUID;
  service: string;
  eventType: string;
  description: string;
  schemaVersion: string;
  jsonSchema?: Record<string, unknown> | undefined;
  createdBy: UUID;
}

export interface EventTypeSearchCriteria {
  tenantId: UUID;
  service?: string | undefined;
  isActive?: boolean | undefined;
  limit: number;
  cursor?: string | undefined;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    limit: number;
    hasMore: boolean;
    nextCursor?: string | undefined;
    totalCount?: number | undefined;
  };
}
