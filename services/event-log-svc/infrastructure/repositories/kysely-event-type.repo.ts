import type { Kysely } from 'kysely';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IEventTypeRepository } from '../../domain/repositories/event-type.repo';
import type {
  EventType,
  CreateEventTypeRequest,
  EventTypeSearchCriteria,
  PaginatedResult,
} from '../../domain/entities/event-type.entity';
import type { EventLogDatabase } from '../database/database';
import { v4 as uuidv4 } from 'uuid';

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
};

export class KyselyEventTypeRepository implements IEventTypeRepository {
  constructor(private readonly db: Kysely<EventLogDatabase>) {}

  async create(request: CreateEventTypeRequest): Promise<EventType> {
    const id = uuidv4();
    const now = new Date();

    const result = await this.db
      .insertInto('event_log.event_types')
      .values({
        id,
        tenantId: request.tenantId,
        service: request.service,
        eventType: request.eventType,
        description: request.description,
        schemaVersion: request.schemaVersion,
        jsonSchema: request.jsonSchema ?? null,
        isActive: true,
        createdAt: now,
        createdBy: request.createdBy,
        updatedAt: now,
        updatedBy: request.createdBy,
        isDeleted: false,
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
      ])
      .executeTakeFirstOrThrow();

    return KyselyEventTypeRepository.mapToEventType(result);
  }

  async findById(id: string, tenantId: UUID): Promise<EventType | null> {
    const result = await this.db
      .selectFrom('event_log.event_types')
      .selectAll()
      .where('id', '=', id)
      .where('tenantId', '=', tenantId.attributes.value) // Enforce tenant isolation
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? KyselyEventTypeRepository.mapToEventType(result) : null;
  }

  async findMany(
    criteria: EventTypeSearchCriteria,
    tenantId: UUID,
  ): Promise<PaginatedResult<EventType>> {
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
      const cursor = KyselyEventTypeRepository.decodeCursor(criteria.cursor);
      query = query.where('createdAt', '<', cursor.createdAt);
    }

    // Limit results (add 1 to check if there are more)
    const results = await query.limit(criteria.limit + 1).execute();

    const hasMore = results.length > criteria.limit;
    const data = hasMore ? results.slice(0, criteria.limit) : results;

    const nextCursor = hasMore
      ? KyselyEventTypeRepository.encodeCursor({
          createdAt: data[data.length - 1].createdAt,
          id: data[data.length - 1].id,
        })
      : '';

    return {
      data: data.map(result => KyselyEventTypeRepository.mapToEventType(result)),
      hasMore,
      nextCursor,
    };
  }

  async update(
    id: string,
    updates: Partial<EventType>,
    tenantId: UUID,
    userId: UUID,
  ): Promise<EventType> {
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
      .where('id', '=', id)
      .where('tenantId', '=', tenantId.attributes.value) // Enforce tenant isolation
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
      ])
      .executeTakeFirstOrThrow();

    return KyselyEventTypeRepository.mapToEventType(result);
  }

  async deactivate(id: string, tenantId: UUID, userId: UUID): Promise<void> {
    const now = new Date();

    const result = await this.db
      .updateTable('event_log.event_types')
      .set({
        isActive: false,
        updatedAt: now,
        updatedBy: userId.attributes.value,
      })
      .where('id', '=', id)
      .where('tenantId', '=', tenantId.attributes.value) // Enforce tenant isolation
      .where('isDeleted', '=', false)
      .execute();

    if (result.length === 0 || result[0].numUpdatedRows === 0n) {
      throw new Error(`Event type with id ${id} not found or access denied`);
    }
  }

  private static mapToEventType(row: EventTypeRow): EventType {
    return {
      id: row.id,
      tenantId: row.tenantId,
      service: row.service,
      eventType: row.eventType,
      description: row.description,
      schemaVersion: row.schemaVersion,
      jsonSchema: row.jsonSchema ?? {},
      isActive: row.isActive,
      createdAt: row.createdAt,
      createdBy: row.createdBy,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
    };
  }

  private static encodeCursor(cursor: { createdAt: Date; id: string }): string {
    return Buffer.from(
      JSON.stringify({
        created_at: cursor.createdAt.toISOString(),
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
