import type { Kysely } from 'kysely';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IEventLogRepository } from '../../domain/repositories/event-log.repo';
import type {
  EventLog,
  CreateEventLogRequest,
  EventSearchCriteria,
  PaginatedResult,
  AggregationCriteria,
  AggregationResult,
} from '../../domain/entities/event-log.entity';
import type { EventLogDatabase } from '../database/database';
import { v4 as uuidv4 } from 'uuid';

export class KyselyEventLogRepository implements IEventLogRepository {
  constructor(private readonly db: Kysely<EventLogDatabase>) {}

  async create(request: CreateEventLogRequest): Promise<EventLog> {
    const id = uuidv4();
    const now = new Date();

    const result = await this.db
      .insertInto('event_log.event_logs')
      .values({
        id,
        userId: request.userId,
        tenantId: request.tenantId,
        service: request.service,
        eventType: request.eventType,
        eventData: request.eventData,
        correlationId: request.correlationId ?? null,
        sessionId: request.sessionId ?? null,
        ipAddress: request.ipAddress ?? null,
        userAgent: request.userAgent ?? null,
        occurredAt: request.occurredAt,
        createdBy: request.createdBy,
        createdAt: now,
        piiClassification: null, // TODO: Implement PII classification
        encryptionMetadata: null, // TODO: Implement encryption
        dataRetentionPolicyId: null,
      })
      .returning([
        'id',
        'userId',
        'tenantId',
        'service',
        'eventType',
        'eventData',
        'correlationId',
        'sessionId',
        'ipAddress',
        'userAgent',
        'occurredAt',
        'createdAt',
        'createdBy',
        'piiClassification',
        'encryptionMetadata',
        'dataRetentionPolicyId',
      ])
      .executeTakeFirstOrThrow();

    return this.mapToEventLog(result);
  }

  async findById(id: string, tenantId: UUID): Promise<EventLog | null> {
    const result = await this.db
      .selectFrom('event_log.event_logs')
      .selectAll()
      .where('id', '=', id)
      .where('tenantId', '=', tenantId.attributes.value) // Enforce tenant isolation
      .executeTakeFirst();

    return result ? this.mapToEventLog(result) : null;
  }

  async findMany(
    criteria: EventSearchCriteria,
    tenantId: UUID
  ): Promise<PaginatedResult<EventLog>> {
    let query = this.db
      .selectFrom('event_log.event_logs')
      .selectAll()
      .where('tenantId', '=', tenantId.attributes.value)
      .orderBy('createdAt', criteria.sortOrder === 'asc' ? 'asc' : 'desc');

    // Apply filters
    if (criteria.userId !== undefined && criteria.userId !== null) {
      query = query.where('userId', '=', criteria.userId);
    }

    if (criteria.service !== undefined && criteria.service !== null) {
      query = query.where('service', '=', criteria.service);
    }

    if (criteria.eventType !== undefined && criteria.eventType !== null) {
      query = query.where('eventType', '=', criteria.eventType);
    }

    if (criteria.correlationId) {
      query = query.where('correlationId', '=', criteria.correlationId);
    }

    if (criteria.fromDate) {
      query = query.where('occurredAt', '>=', criteria.fromDate);
    }

    if (criteria.toDate) {
      query = query.where('occurredAt', '<=', criteria.toDate);
    }

    // Handle cursor-based pagination
    if (criteria.cursor) {
      const cursor = this.decodeCursor(criteria.cursor);
      if (criteria.sortOrder === 'asc') {
        query = query.where('createdAt', '>', cursor.createdAt);
      } else {
        query = query.where('createdAt', '<', cursor.createdAt);
      }
    }

    // Limit results (add 1 to check if there are more)
    const results = await query.limit(criteria.limit + 1).execute();

    const hasMore = results.length > criteria.limit;
    const data = hasMore ? results.slice(0, criteria.limit) : results;

    const nextCursor = hasMore
      ? this.encodeCursor({
          createdAt: data[data.length - 1].createdAt,
          id: data[data.length - 1].id,
        })
      : undefined;

    return {
      data: data.map(result => this.mapToEventLog(result)),
      pagination: {
        limit: criteria.limit,
        hasMore,
        nextCursor,
      },
    };
  }

  async aggregate(
    criteria: AggregationCriteria,
    tenantId: UUID
  ): Promise<AggregationResult> {
    // This is a simplified implementation - a production version would be more optimized
    let query = this.db
      .selectFrom('event_log.event_logs')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('occurredAt', '>=', criteria.fromDate)
      .where('occurredAt', '<=', criteria.toDate);

    if (criteria.service) {
      query = query.where('service', '=', criteria.service);
    }

    if (criteria.eventType) {
      query = query.where('eventType', '=', criteria.eventType);
    }

    switch (criteria.aggregationType) {
      case 'daily_counts':
        return this.getDailyCounts(query, criteria);
      case 'hourly_counts':
        return this.getHourlyCounts(query, criteria);
      case 'service_summary':
        return this.getServiceSummary(query, criteria);
      case 'event_type_summary':
        return this.getEventTypeSummary(query, criteria);
      default:
        throw new Error(`Unsupported aggregation type: ${criteria.aggregationType}`);
    }
  }

  private async getDailyCounts(
    query: any,
    criteria: AggregationCriteria,
  ): Promise<AggregationResult> {
    // Simplified implementation - would use SQL date functions in production
    const results = await query
      .select(['service', 'eventType'])
      .select(eb => eb.fn.count('id').as('count'))
      .execute();

    const totalEvents = results.reduce((sum, row) => sum + Number(row.count), 0);

    return {
      aggregationType: criteria.aggregationType,
      period: {
        from: criteria.fromDate,
        to: criteria.toDate,
      },
      results: [
        {
          date: criteria.fromDate.toISOString().split('T')[0],
          totalEvents,
          breakdown: results.reduce((acc, row) => {
            acc[row.service] = Number(row.count);
            return acc;
          }, {} as Record<string, number>),
        },
      ],
      summary: {
        totalEvents,
        averagePerDay: totalEvents,
        peakDay: criteria.fromDate.toISOString().split('T')[0],
        peakEvents: totalEvents,
      },
    };
  }

  private async getHourlyCounts(query: any, criteria: AggregationCriteria): Promise<AggregationResult> {
    // Placeholder implementation
    return this.getDailyCounts(query, criteria);
  }

  private async getServiceSummary(query: any, criteria: AggregationCriteria): Promise<AggregationResult> {
    const results = await query
      .select('service')
      .select(eb => eb.fn.count('id').as('count'))
      .groupBy('service')
      .execute();

    const totalEvents = results.reduce((sum, row) => sum + Number(row.count), 0);

    return {
      aggregationType: criteria.aggregationType,
      period: {
        from: criteria.fromDate,
        to: criteria.toDate,
      },
      results: [
        {
          totalEvents,
          breakdown: results.reduce((acc, row) => {
            acc[row.service] = Number(row.count);
            return acc;
          }, {} as Record<string, number>),
        },
      ],
      summary: {
        totalEvents,
      },
    };
  }

  private async getEventTypeSummary(query: any, criteria: AggregationCriteria): Promise<AggregationResult> {
    const results = await query
      .select('eventType')
      .select(eb => eb.fn.count('id').as('count'))
      .groupBy('eventType')
      .execute();

    const totalEvents = results.reduce((sum, row) => sum + Number(row.count), 0);

    return {
      aggregationType: criteria.aggregationType,
      period: {
        from: criteria.fromDate,
        to: criteria.toDate,
      },
      results: [
        {
          totalEvents,
          breakdown: results.reduce((acc, row) => {
            acc[row.eventType] = Number(row.count);
            return acc;
          }, {} as Record<string, number>),
        },
      ],
      summary: {
        totalEvents,
      },
    };
  }

  private mapToEventLog(row: any): EventLog {
    return {
      id: row.id,
      userId: row.userId,
      tenantId: row.tenantId,
      service: row.service,
      eventType: row.eventType,
      eventData: row.eventData,
      correlationId: row.correlationId,
      sessionId: row.sessionId,
      ipAddress: row.ipAddress,
      userAgent: row.userAgent,
      occurredAt: row.occurredAt,
      createdAt: row.createdAt,
      createdBy: row.createdBy,
      piiClassification: row.piiClassification,
      encryptionMetadata: row.encryptionMetadata,
      dataRetentionPolicyId: row.dataRetentionPolicyId,
    };
  }

  private encodeCursor(cursor: { createdAt: Date; id: string }): string {
    return Buffer.from(JSON.stringify({
      created_at: cursor.createdAt.toISOString(),
      id: cursor.id,
    })).toString('base64');
  }

  private decodeCursor(cursor: string): { createdAt: Date; id: string } {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64').toString());
    return {
      createdAt: new Date(decoded.created_at),
      id: decoded.id,
    };
  }
}