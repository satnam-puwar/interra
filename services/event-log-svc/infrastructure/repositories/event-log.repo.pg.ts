import type {
  AggregationCriteria,
  AggregationResult,
  CreateEventLogRequest,
  EventLog,
  EventSearchCriteria,
  PaginatedResult,
  PIIClassification,
} from '@domain/entities';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { EventLogDatabase } from '@infrastructure/database/database';
import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Kysely, SelectQueryBuilder } from 'kysely';
import { v4 as uuidv4 } from 'uuid';

export class PgEventLogRepository implements IEventLogRepository {
  constructor(private readonly db: Kysely<EventLogDatabase>) {}

  async create(request: CreateEventLogRequest): Promise<EventLog> {
    const id = uuidv4();
    const now = new Date();

    const result = await this.db
      .insertInto('event_log.event_logs')
      .values({
        id,
        userId: request.userId.attributes.value,
        tenantId: request.tenantId.attributes.value,
        service: request.service,
        eventType: request.eventType,
        eventData: request.eventData ?? null,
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

    return {
      id: new UUID(result.id),
      userId: new UUID(result.userId),
      tenantId: new UUID(result.tenantId),
      service: result.service,
      eventType: result.eventType,
      eventData: result.eventData ?? undefined,
      correlationId: result.correlationId ?? undefined,
      sessionId: result.sessionId ?? undefined,
      ipAddress: result.ipAddress ?? undefined,
      userAgent: result.userAgent ?? undefined,
      occurredAt: result.occurredAt,
      createdAt: result.createdAt,
      createdBy: result.createdBy,
      piiClassification: result.piiClassification
        ? result.piiClassification.map((item: Record<string, unknown>) => {
            const result: PIIClassification = {
              field: item.field as string,
              level: ['direct', 'quasi', 'sensitive'].includes(item.level as string)
                ? (item.level as 'direct' | 'quasi' | 'sensitive')
                : 'quasi',
              category: item.category as string,
              maskingStrategy: ['hash', 'tokenize', 'redact', 'anonymize'].includes(item.maskingStrategy as string)
                ? (item.maskingStrategy as 'hash' | 'tokenize' | 'redact' | 'anonymize')
                : 'redact',
              confidence: 0,
              autoEncrypted: false,
            };
            return result;
          })
        : undefined,
      encryptionMetadata: result.encryptionMetadata
        ? {
            encryptedFields: result.encryptionMetadata.encryptedFields as string[],
            keyVersion: result.encryptionMetadata.keyVersion as string,
            algorithm: 'A256GCM',
            tenantId: new UUID(result.encryptionMetadata.tenantId as string),
            encryptedAt: new Date(result.encryptionMetadata.encryptedAt as string),
          }
        : undefined,
      dataRetentionPolicyId: result.dataRetentionPolicyId ?? undefined,
    };
  }

  async findById(id: UUID, tenantId: UUID): Promise<EventLog | null> {
    const result = await this.db
      .selectFrom('event_log.event_logs')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value) // Enforce tenant isolation
      .executeTakeFirst();

    return result
      ? {
          id: new UUID(result.id),
          userId: new UUID(result.userId),
          tenantId: new UUID(result.tenantId),
          service: result.service,
          eventType: result.eventType,
          eventData: result.eventData ?? undefined,
          correlationId: result.correlationId ?? undefined,
          sessionId: result.sessionId ?? undefined,
          ipAddress: result.ipAddress ?? undefined,
          userAgent: result.userAgent ?? undefined,
          occurredAt: result.occurredAt,
          createdAt: result.createdAt,
          createdBy: result.createdBy,
          piiClassification: result.piiClassification
            ? result.piiClassification.map((item: Record<string, unknown>) => {
                const classification: PIIClassification = {
                  field: item.field as string,
                  level: ['direct', 'quasi', 'sensitive'].includes(item.level as string)
                    ? (item.level as 'direct' | 'quasi' | 'sensitive')
                    : 'quasi',
                  category: item.category as string,
                  maskingStrategy: ['hash', 'tokenize', 'redact', 'anonymize'].includes(item.maskingStrategy as string)
                    ? (item.maskingStrategy as 'hash' | 'tokenize' | 'redact' | 'anonymize')
                    : 'redact',
                  confidence: 0,
                  autoEncrypted: false,
                };
                return classification;
              })
            : undefined,
          encryptionMetadata: result.encryptionMetadata
            ? {
                encryptedFields: result.encryptionMetadata.encryptedFields as string[],
                keyVersion: result.encryptionMetadata.keyVersion as string,
                algorithm: 'A256GCM',
                tenantId: new UUID(result.encryptionMetadata.tenantId as string),
                encryptedAt: new Date(result.encryptionMetadata.encryptedAt as string),
              }
            : undefined,
          dataRetentionPolicyId: result.dataRetentionPolicyId ?? undefined,
        }
      : null;
  }

  async findMany(criteria: EventSearchCriteria, tenantId: UUID): Promise<PaginatedResult<EventLog>> {
    let query = this.db.selectFrom('event_log.event_logs').where('tenantId', '=', tenantId.attributes.value);

    // Apply filters
    if (criteria.userId !== undefined && criteria.userId !== null) {
      query = query.where('userId', '=', criteria.userId.attributes.value);
    }

    if (criteria.service !== undefined && criteria.service !== null) {
      query = query.where('service', '=', criteria.service);
    }

    if (criteria.eventType !== undefined && criteria.eventType !== null) {
      query = query.where('eventType', '=', criteria.eventType);
    }

    if (criteria.correlationId != null) {
      query = query.where('correlationId', '=', criteria.correlationId);
    }

    if (criteria.fromDate) {
      query = query.where('occurredAt', '>=', criteria.fromDate);
    }

    if (criteria.toDate) {
      query = query.where('occurredAt', '<=', criteria.toDate);
    }

    // build the query for the page data
    let pageDataQuery = query.selectAll().orderBy('createdAt', criteria.sortOrder === 'asc' ? 'asc' : 'desc');

    // Handle cursor-based pagination
    if (criteria.cursor != null) {
      const cursor = PgEventLogRepository.decodeCursor(criteria.cursor);
      if (criteria.sortOrder === 'asc') {
        pageDataQuery = pageDataQuery.where('createdAt', '>', cursor.createdAt);
      } else {
        pageDataQuery = pageDataQuery.where('createdAt', '<', cursor.createdAt);
      }
    }

    // Apply limit
    const limit = Math.min(criteria.limit ?? 50, 100);

    // Limit results (add 1 to check if there are more)
    const results = await pageDataQuery.limit(limit + 1).execute();

    const hasMore = results.length > limit;
    const data = hasMore ? results.slice(0, limit) : results;

    const nextCursor = hasMore
      ? PgEventLogRepository.encodeCursor({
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
      data: data.map(result => {
        return {
          id: new UUID(result.id),
          userId: new UUID(result.userId),
          tenantId: new UUID(result.tenantId),
          service: result.service,
          eventType: result.eventType,
          eventData: result.eventData ?? undefined,
          correlationId: result.correlationId ?? undefined,
          sessionId: result.sessionId ?? undefined,
          ipAddress: result.ipAddress ?? undefined,
          userAgent: result.userAgent ?? undefined,
          occurredAt: result.occurredAt,
          createdAt: result.createdAt,
          createdBy: result.createdBy,
          piiClassification: result.piiClassification
            ? result.piiClassification.map((item: Record<string, unknown>) => {
                const classification: PIIClassification = {
                  field: item.field as string,
                  level: ['direct', 'quasi', 'sensitive'].includes(item.level as string)
                    ? (item.level as 'direct' | 'quasi' | 'sensitive')
                    : 'quasi',
                  category: item.category as string,
                  maskingStrategy: ['hash', 'tokenize', 'redact', 'anonymize'].includes(item.maskingStrategy as string)
                    ? (item.maskingStrategy as 'hash' | 'tokenize' | 'redact' | 'anonymize')
                    : 'redact',
                  confidence: 0,
                  autoEncrypted: false,
                };
                return classification;
              })
            : undefined,
          encryptionMetadata: result.encryptionMetadata
            ? {
                encryptedFields: result.encryptionMetadata.encryptedFields as string[],
                keyVersion: result.encryptionMetadata.keyVersion as string,
                algorithm: 'A256GCM',
                tenantId: new UUID(result.encryptionMetadata.tenantId as string),
                encryptedAt: new Date(result.encryptionMetadata.encryptedAt as string),
              }
            : undefined,
          dataRetentionPolicyId: result.dataRetentionPolicyId ?? undefined,
        };
      }),
      pagination: {
        limit,
        hasMore,
        totalCount,
        nextCursor,
      },
    };
  }

  async aggregate(criteria: AggregationCriteria, tenantId: UUID): Promise<AggregationResult> {
    // This is a simplified implementation - a production version would be more optimized
    let query = this.db
      .selectFrom('event_log.event_logs')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('occurredAt', '>=', criteria.fromDate)
      .where('occurredAt', '<=', criteria.toDate);

    if (criteria.service != null) {
      query = query.where('service', '=', criteria.service);
    }

    if (criteria.eventType != null) {
      query = query.where('eventType', '=', criteria.eventType);
    }

    switch (criteria.aggregationType) {
      case 'daily_counts':
        return PgEventLogRepository.getDailyCounts(query, criteria);
      case 'hourly_counts':
        return PgEventLogRepository.getHourlyCounts(query, criteria);
      case 'service_summary':
        return PgEventLogRepository.getServiceSummary(query, criteria);
      case 'event_type_summary':
        return PgEventLogRepository.getEventTypeSummary(query, criteria);
      default:
        throw new BadValueError(
          `Unsupported aggregation type: ${
            typeof criteria.aggregationType === 'string' ? criteria.aggregationType : String(criteria.aggregationType)
          }`,
        );
    }
  }

  private static async getDailyCounts(
    query: SelectQueryBuilder<EventLogDatabase, 'event_log.event_logs', {}>,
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
          breakdown: results.reduce(
            (acc, row) => {
              acc[row.service] = Number(row.count);
              return acc;
            },
            {} as Record<string, number>,
          ),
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

  private static async getHourlyCounts(
    query: SelectQueryBuilder<EventLogDatabase, 'event_log.event_logs', {}>,
    criteria: AggregationCriteria,
  ): Promise<AggregationResult> {
    // Placeholder implementation
    return PgEventLogRepository.getDailyCounts(query, criteria);
  }

  private static async getServiceSummary(
    query: SelectQueryBuilder<EventLogDatabase, 'event_log.event_logs', {}>,
    criteria: AggregationCriteria,
  ): Promise<AggregationResult> {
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
          breakdown: results.reduce(
            (acc, row) => {
              acc[row.service] = Number(row.count);
              return acc;
            },
            {} as Record<string, number>,
          ),
        },
      ],
      summary: {
        totalEvents,
      },
    };
  }

  private static async getEventTypeSummary(
    query: SelectQueryBuilder<EventLogDatabase, 'event_log.event_logs', {}>,
    criteria: AggregationCriteria,
  ): Promise<AggregationResult> {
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
          breakdown: results.reduce(
            (acc, row) => {
              acc[row.eventType] = Number(row.count);
              return acc;
            },
            {} as Record<string, number>,
          ),
        },
      ],
      summary: {
        totalEvents,
      },
    };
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
      createdAt: new Date(decoded.createdAt),
      id: decoded.id,
    };
  }
}
