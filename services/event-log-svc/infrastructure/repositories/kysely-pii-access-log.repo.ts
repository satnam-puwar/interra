import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';
import { v4 as uuidv4 } from 'uuid';
import type {
  PIIAccessLog,
  CreatePIIAccessLogRequest,
  PIIAccessLogSearchCriteria,
  PaginatedPIIAccessLogResult,
  PIIAccessType,
} from '@domain/entities/pii-access-log.entity';
import type { IPIIAccessLogRepository } from '@domain/repositories/pii-access-log.repo';
import type { EventLogDatabase } from '../database/database';

type PIIAccessLogRow = {
  id: string;
  eventLogId: string;
  principalId: string;
  tenantId: string;
  accessType: string;
  piiFields: string; // JSONB stored as string
  accessReason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  sessionId: string | null;
  correlationId: string | null;
  accessedAt: Date;
  riskScore: number | null;
  complianceFlags: Record<string, unknown> | null;
  createdAt: Date;
};

export class KyselyPIIAccessLogRepository implements IPIIAccessLogRepository {
  constructor(private readonly db: Kysely<EventLogDatabase>) {}

  async create(request: CreatePIIAccessLogRequest): Promise<PIIAccessLog> {
    const id = uuidv4();
    const now = new Date();

    const result = await this.db
      .insertInto('event_log.pii_access_log')
      .values({
        id,
        eventLogId: request.eventLogId,
        principalId: request.principalId,
        tenantId: request.tenantId,
        accessType: request.accessType,
        piiFields: JSON.stringify(request.piiFields),
        accessReason:
          request.accessReason !== null && request.accessReason !== undefined && request.accessReason.trim() !== ''
            ? request.accessReason
            : null,
        ipAddress:
          request.ipAddress !== null && request.ipAddress !== undefined && request.ipAddress.trim() !== ''
            ? request.ipAddress
            : null,
        userAgent:
          request.userAgent !== null && request.userAgent !== undefined && request.userAgent.trim() !== ''
            ? request.userAgent
            : null,
        sessionId:
          request.sessionId !== null && request.sessionId !== undefined && request.sessionId.trim() !== ''
            ? request.sessionId
            : null,
        correlationId:
          request.correlationId !== null && request.correlationId !== undefined && request.correlationId.trim() !== ''
            ? request.correlationId
            : null,
        accessedAt: now,
        riskScore: request.riskScore ?? null,
        complianceFlags: request.complianceFlags ?? null,
        createdAt: now,
      })
      .returning([
        'id',
        'eventLogId',
        'principalId',
        'tenantId',
        'accessType',
        'piiFields',
        'accessReason',
        'ipAddress',
        'userAgent',
        'sessionId',
        'correlationId',
        'accessedAt',
        'riskScore',
        'complianceFlags',
        'createdAt',
      ])
      .executeTakeFirstOrThrow();

    return KyselyPIIAccessLogRepository.mapRowToEntity(result);
  }

  async findById(id: string, tenantId: UUID): Promise<PIIAccessLog | null> {
    const result = await this.db
      .selectFrom('event_log.pii_access_log')
      .selectAll()
      .where('id', '=', id)
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirst();

    return result ? KyselyPIIAccessLogRepository.mapRowToEntity(result) : null;
  }

  async findMany(criteria: PIIAccessLogSearchCriteria, tenantId: UUID): Promise<PaginatedPIIAccessLogResult> {
    let query = this.db
      .selectFrom('event_log.pii_access_log')
      .selectAll()
      .where('tenantId', '=', tenantId.attributes.value)
      .orderBy('accessedAt', criteria.sortOrder === 'asc' ? 'asc' : 'desc');

    // Apply filters
    if (criteria.eventLogId !== undefined && criteria.eventLogId !== null) {
      query = query.where('eventLogId', '=', criteria.eventLogId);
    }

    if (criteria.principalId !== undefined && criteria.principalId !== null) {
      query = query.where('principalId', '=', criteria.principalId);
    }

    if (criteria.accessType !== undefined && criteria.accessType !== null) {
      query = query.where('accessType', '=', criteria.accessType);
    }

    if (criteria.piiField !== undefined && criteria.piiField !== null) {
      // Use JSONB containment operator for searching within the JSON array
      query = query.where('piiFields', '@>', JSON.stringify([criteria.piiField]) as unknown as string);
    }

    if (criteria.dateFrom !== undefined && criteria.dateFrom !== null) {
      query = query.where('accessedAt', '>=', criteria.dateFrom);
    }

    if (criteria.dateTo !== undefined && criteria.dateTo !== null) {
      query = query.where('accessedAt', '<=', criteria.dateTo);
    }

    if (criteria.minRiskScore !== undefined && criteria.minRiskScore !== null) {
      query = query.where('riskScore', '>=', criteria.minRiskScore);
    }

    if (criteria.maxRiskScore !== undefined && criteria.maxRiskScore !== null) {
      query = query.where('riskScore', '<=', criteria.maxRiskScore);
    }

    // TODO: Implement JSON key existence check for complianceFlags
    // if (criteria.complianceFlag !== undefined && criteria.complianceFlag !== null) {
    //   query = query.where('complianceFlags', '?', criteria.complianceFlag);
    // }

    // Handle cursor-based pagination
    if (criteria.cursor !== undefined && criteria.cursor !== null) {
      const cursorDate = new Date(criteria.cursor);
      if (criteria.sortOrder === 'asc') {
        query = query.where('accessedAt', '>', cursorDate);
      } else {
        query = query.where('accessedAt', '<', cursorDate);
      }
    }

    const limit = Math.min(criteria.limit ?? 50, 100);
    const results = await query.limit(limit + 1).execute();

    const hasNextPage = results.length > limit;
    const items = (hasNextPage ? results.slice(0, -1) : results).map(row =>
      KyselyPIIAccessLogRepository.mapRowToEntity(row),
    );

    const nextCursor: string | undefined =
      hasNextPage && items.length > 0 ? items[items.length - 1]!.accessedAt.toISOString() : undefined;

    // Get total count (this could be optimized with caching)
    const totalCountResult = await this.db
      .selectFrom('event_log.pii_access_log')
      .select(eb => eb.fn.count<number>('id').as('count'))
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirstOrThrow();

    const result: PaginatedPIIAccessLogResult = {
      items,
      totalCount: totalCountResult.count,
      hasNextPage,
    };

    if (nextCursor !== undefined && nextCursor !== null && nextCursor !== '') {
      result.nextCursor = nextCursor;
    }

    return result;
  }

  async findByEventLogId(eventLogId: string, tenantId: UUID): Promise<PIIAccessLog[]> {
    const results = await this.db
      .selectFrom('event_log.pii_access_log')
      .selectAll()
      .where('eventLogId', '=', eventLogId)
      .where('tenantId', '=', tenantId.attributes.value)
      .orderBy('accessedAt', 'desc')
      .execute();

    return results.map(row => KyselyPIIAccessLogRepository.mapRowToEntity(row));
  }

  async findByPrincipalId(principalId: string, tenantId: UUID): Promise<PIIAccessLog[]> {
    const results = await this.db
      .selectFrom('event_log.pii_access_log')
      .selectAll()
      .where('principalId', '=', principalId)
      .where('tenantId', '=', tenantId.attributes.value)
      .orderBy('accessedAt', 'desc')
      .limit(100) // Limit for performance
      .execute();

    return results.map(row => KyselyPIIAccessLogRepository.mapRowToEntity(row));
  }

  async findHighRiskAccesses(minRiskScore: number, tenantId: UUID, limit = 50): Promise<PIIAccessLog[]> {
    const results = await this.db
      .selectFrom('event_log.pii_access_log')
      .selectAll()
      .where('tenantId', '=', tenantId.attributes.value)
      .where('riskScore', '>=', minRiskScore)
      .orderBy('riskScore', 'desc')
      .orderBy('accessedAt', 'desc')
      .limit(Math.min(limit, 100))
      .execute();

    return results.map(row => KyselyPIIAccessLogRepository.mapRowToEntity(row));
  }

  async getAccessStats(
    principalId: string,
    tenantId: UUID,
    periodHours: number,
  ): Promise<{
    totalAccesses: number;
    uniqueEvents: number;
    averageRiskScore: number;
    highRiskAccesses: number;
  }> {
    const startDate = new Date(Date.now() - periodHours * 60 * 60 * 1000);

    const result = await this.db
      .selectFrom('event_log.pii_access_log')
      .select(eb => [
        eb.fn.count<number>('id').as('totalAccesses'),
        eb.fn.count<number>('eventLogId').distinct().as('uniqueEvents'),
        eb.fn.avg<number>('riskScore').as('averageRiskScore'),
        eb.fn.count<number>('id').filterWhere('riskScore', '>=', 70).as('highRiskAccesses'),
      ])
      .where('principalId', '=', principalId)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('accessedAt', '>=', startDate)
      .executeTakeFirstOrThrow();

    return {
      totalAccesses: result.totalAccesses,
      uniqueEvents: result.uniqueEvents,
      averageRiskScore: result.averageRiskScore ? Math.round(result.averageRiskScore) : 0,
      highRiskAccesses: result.highRiskAccesses,
    };
  }

  private static mapRowToEntity(row: PIIAccessLogRow): PIIAccessLog {
    const entity: PIIAccessLog = {
      id: row.id,
      eventLogId: row.eventLogId,
      principalId: row.principalId,
      tenantId: row.tenantId,
      accessType: row.accessType as PIIAccessType,
      piiFields: typeof row.piiFields === 'string' ? JSON.parse(row.piiFields) : row.piiFields,
      accessedAt: row.accessedAt,
      createdAt: row.createdAt,
    };

    if (row.accessReason !== null) {
      entity.accessReason = row.accessReason;
    }

    if (row.ipAddress !== null) {
      entity.ipAddress = row.ipAddress;
    }

    if (row.userAgent !== null) {
      entity.userAgent = row.userAgent;
    }

    if (row.sessionId !== null) {
      entity.sessionId = row.sessionId;
    }

    if (row.correlationId !== null) {
      entity.correlationId = row.correlationId;
    }

    if (row.riskScore !== null) {
      entity.riskScore = row.riskScore;
    }

    if (row.complianceFlags !== null) {
      entity.complianceFlags = row.complianceFlags;
    }

    return entity;
  }
}
