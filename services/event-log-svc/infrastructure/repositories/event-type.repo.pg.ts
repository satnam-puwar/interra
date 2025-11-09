import type {
  EventType,
  EventTypeSearchCriteria,
  PaginatedResult,
  EventTypeAttributes,
} from '@domain/entities/event-type.entity';
import { EventType as EventTypeEntity } from '@domain/entities/event-type.entity';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { UUID as UUIDClass } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';
import type { EventLogDatabase } from '../database/database';

type EventTypeRow = {
  tenantId: string;
  service: string;
  eventType: string;
  description: string;
  schemaVersion: string;
  jsonSchema: Record<string, unknown> | null;
  isActive: boolean;
  id: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  isDeleted?: boolean;
};

export class PgEventTypeRepository implements IEventTypeRepository {
  constructor(private readonly db: Kysely<EventLogDatabase>) {}

  async create(attributes: EventTypeAttributes, metadata: EntityMetadata): Promise<EventType> {
    const id = metadata.id ?? new UUIDClass();
    const now = new Date();

    const result = await this.db
      .insertInto('event_log.event_types')
      .values({
        id: id.attributes.value,
        tenantId: attributes.tenantId.attributes.value,
        service: attributes.service,
        eventType: attributes.eventType,
        description: attributes.description,
        schemaVersion: attributes.schemaVersion,
        jsonSchema: attributes.jsonSchema ?? null,
        isActive: attributes.isActive,
        createdAt: metadata.createdAt ?? now,
        createdBy: metadata.createdBy.attributes.value,
        updatedAt: metadata.updatedAt ?? now,
        updatedBy: metadata.updatedBy.attributes.value,
        isDeleted: metadata.isDeleted ?? false,
      })
      .returning([
        'id',
        'tenantId',
        'service',
        'eventType',
        'description',
        'schemaVersion',
        'jsonSchema',
        'isActive',
        'createdAt',
        'createdBy',
        'updatedAt',
        'updatedBy',
        'isDeleted',
      ])
      .executeTakeFirstOrThrow();

    return PgEventTypeRepository.mapToEventType(result);
  }

  async findById(id: UUID, tenantId: UUID): Promise<EventType | null> {
    const result = await this.db
      .selectFrom('event_log.event_types')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? PgEventTypeRepository.mapToEventType(result) : null;
  }

  async findMany(criteria: EventTypeSearchCriteria, tenantId: UUID): Promise<PaginatedResult<EventType>> {
    let query = this.db
      .selectFrom('event_log.event_types')
      .selectAll()
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .orderBy('createdAt', 'desc');

    // Apply filters
    if (criteria.service !== undefined && criteria.service !== null) {
      query = query.where('service', '=', criteria.service);
    }

    if (criteria.isActive !== undefined) {
      query = query.where('isActive', '=', criteria.isActive);
    }

    // Handle cursor-based pagination
    if (criteria.cursor != null) {
      const cursor = PgEventTypeRepository.decodeCursor(criteria.cursor);
      query = query.where('createdAt', '<', cursor.createdAt);
    }

    // Limit results (add 1 to check if there are more)
    const results = await query.limit(criteria.limit + 1).execute();

    const hasMore = results.length > criteria.limit;
    const data = hasMore ? results.slice(0, criteria.limit) : results;

    const nextCursor = hasMore
      ? PgEventTypeRepository.encodeCursor({
          createdAt: data[data.length - 1].createdAt,
          id: data[data.length - 1].id,
        })
      : '';

    return {
      data: data.map(result => PgEventTypeRepository.mapToEventType(result)),
      hasMore,
      nextCursor,
    };
  }

  async update(id: UUID, updates: Partial<EventTypeAttributes>, tenantId: UUID, userId: UUID): Promise<EventType> {
    const now = new Date();

    const result = await this.db
      .updateTable('event_log.event_types')
      .set({
        description: updates.description,
        schemaVersion: updates.schemaVersion,
        jsonSchema: updates.jsonSchema,
        updatedAt: now,
        updatedBy: userId.attributes.value,
      })
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .returning([
        'id',
        'tenantId',
        'service',
        'eventType',
        'description',
        'schemaVersion',
        'jsonSchema',
        'isActive',
        'createdAt',
        'createdBy',
        'updatedAt',
        'updatedBy',
        'isDeleted',
      ])
      .executeTakeFirstOrThrow();

    return PgEventTypeRepository.mapToEventType(result);
  }

  async deactivate(id: UUID, tenantId: UUID, userId: UUID): Promise<void> {
    const now = new Date();

    const result = await this.db
      .updateTable('event_log.event_types')
      .set({
        isActive: false,
        updatedAt: now,
        updatedBy: userId.attributes.value,
      })
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .execute();

    if (result.length === 0 || result[0].numUpdatedRows === 0n) {
      throw new Error(`Event type with id ${id.attributes.value} not found or access denied`);
    }
  }

  private static mapToEventType(row: EventTypeRow): EventType {
    return EventTypeEntity.create(
      {
        tenantId: new UUIDClass(row.tenantId),
        service: row.service,
        eventType: row.eventType,
        description: row.description,
        schemaVersion: row.schemaVersion,
        jsonSchema: row.jsonSchema ?? null,
        isActive: row.isActive,
      },
      {
        id: new UUIDClass(row.id),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        createdBy: new UUIDClass(row.createdBy),
        updatedBy: new UUIDClass(row.updatedBy),
        isDeleted: row.isDeleted ?? false,
      },
    );
  }

  private static encodeCursor(cursor: { createdAt: Date; id: string }): string {
    return Buffer.from(
      JSON.stringify({
        createdAt: cursor.createdAt.toISOString(),
        id: cursor.id,
      }),
    ).toString('base64');
  }

  private static decodeCursor(cursor: string): { createdAt: Date; id: string } {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64').toString());
    return {
      createdAt: new Date(decoded.created_at),
      id: decoded.id,
    };
  }
}
