import type { EventType, EventTypeSearchCriteria, PaginatedResult } from '@domain/entities';
import { EventType as EventTypeEntity } from '@domain/entities/event-type.entity';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { EventLogDatabase } from '@infrastructure/database/database';
import { BadValueError } from '@intterra/errors';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { UUID as UUIDClass } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';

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

  async save(entity: EventType): Promise<EventType> {
    // Check if entity exists in database
    const existing = await this.db
      .selectFrom('event_log.event_types')
      .select(['id', 'tenantId'])
      .where('id', '=', entity.id.attributes.value)
      .executeTakeFirst();

    if (existing) {
      if (existing.tenantId !== entity.attributes.tenantId.attributes.value) {
        throw new BadValueError('Tenant mismatch: cannot save entity for a different tenant');
      }

      // Update existing entity
      const result = await this.db
        .updateTable('event_log.event_types')
        .set({
          description: entity.attributes.description,
          schemaVersion: entity.attributes.schemaVersion,
          jsonSchema: entity.attributes.jsonSchema,
          isActive: entity.attributes.isActive,
          updatedAt: entity.updatedAt,
          updatedBy: entity.updatedBy.attributes.value,
          isDeleted: entity.isDeleted,
        })
        .where('id', '=', entity.id.attributes.value)
        .where('tenantId', '=', entity.attributes.tenantId.attributes.value)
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
    } else {
      // Insert new entity
      const result = await this.db
        .insertInto('event_log.event_types')
        .values({
          id: entity.id.attributes.value,
          tenantId: entity.attributes.tenantId.attributes.value,
          service: entity.attributes.service,
          eventType: entity.attributes.eventType,
          description: entity.attributes.description,
          schemaVersion: entity.attributes.schemaVersion,
          jsonSchema: entity.attributes.jsonSchema,
          isActive: entity.attributes.isActive,
          createdAt: entity.createdAt,
          createdBy: entity.createdBy.attributes.value,
          updatedAt: entity.updatedAt,
          updatedBy: entity.updatedBy.attributes.value,
          isDeleted: entity.isDeleted,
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
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false);

    // Apply filters
    if (criteria.service !== undefined && criteria.service !== null) {
      query = query.where('service', '=', criteria.service);
    }

    if (criteria.isActive !== undefined) {
      query = query.where('isActive', '=', criteria.isActive);
    }

    // build the query for the page data
    let pageDataQuery = query.selectAll().orderBy('createdAt', 'desc');

    // Handle cursor-based pagination
    if (criteria.cursor != null) {
      const cursor = PgEventTypeRepository.decodeCursor(criteria.cursor);
      pageDataQuery = pageDataQuery.where('createdAt', '<', cursor.createdAt);
    }

    // Apply limit
    const limit = Math.min(criteria.limit ?? 50, 100);

    // Limit results (add 1 to check if there are more)
    const results = await pageDataQuery.limit(limit + 1).execute();

    const hasMore = results.length > limit;
    const data = hasMore ? results.slice(0, limit) : results;

    const nextCursor = hasMore
      ? PgEventTypeRepository.encodeCursor({
          createdAt: data[data.length - 1].createdAt,
          id: data[data.length - 1].id,
        })
      : undefined;

    let totalCount = data.length;

    if (hasMore) {
      const countResult = await query.select(eb => eb.fn.countAll<number>().as('count')).executeTakeFirst();
      totalCount = countResult?.count ?? 0;
    }

    return {
      data: data.map(result => PgEventTypeRepository.mapToEventType(result)),
      pagination: {
        limit,
        hasMore,
        totalCount,
        nextCursor,
      },
    };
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
