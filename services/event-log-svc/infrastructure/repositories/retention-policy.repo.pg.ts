import type {
  PaginatedRetentionPolicyResult,
  RetentionPolicy,
  RetentionPolicySearchCriteria,
} from '@domain/entities/retention-policy.entity';
import { RetentionPolicy as RetentionPolicyEntity } from '@domain/entities/retention-policy.entity';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import { BadValueError } from '@intterra/errors';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { UUID as UUIDClass } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';
import { sql } from 'kysely';
import type { EventLogDatabase } from '../database/database';

type RetentionPolicyRow = {
  id: string;
  tenantId: string;
  policyName: string;
  description: string | null;
  retentionPeriodDays: number;
  piiRetentionPeriodDays: number | null;
  legalBasis: string | null;
  appliesToServices: string | null;
  appliesToEventTypes: string | null;
  autoDeleteEnabled: boolean;
  isDefault: boolean;
  isActive: boolean;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
  isDeleted: boolean;
};

export class PgRetentionPolicyRepository implements IRetentionPolicyRepository {
  constructor(private readonly db: Kysely<EventLogDatabase>) {}

  async save(entity: RetentionPolicy): Promise<RetentionPolicy> {
    const now = new Date();

    // Wrap in transaction to ensure atomicity when unsetting other defaults
    return await this.db.transaction().execute(async trx => {
      // If this is being set as default, unset any existing defaults first
      if (entity.attributes.isDefault === true) {
        await trx
          .updateTable('event_log.retention_policies')
          .set({
            isDefault: false,
            updatedAt: now,
            updatedBy: entity.updatedBy.attributes.value,
          })
          .where('tenantId', '=', entity.attributes.tenantId.attributes.value)
          .where('isDefault', '=', true)
          .where('id', '!=', entity.id.attributes.value)
          .where('isDeleted', '=', false)
          .execute();
      }

      // Check if entity exists in database
      const existing = await trx
        .selectFrom('event_log.retention_policies')
        .select(['id', 'tenantId'])
        .where('id', '=', entity.id.attributes.value)
        .where('tenantId', '=', entity.attributes.tenantId.attributes.value)
        .executeTakeFirst();

      if (existing) {
        if (existing.tenantId !== entity.attributes.tenantId.attributes.value) {
          throw new BadValueError('Tenant ID mismatch on update');
        }

        // Update existing entity
        const result = await trx
          .updateTable('event_log.retention_policies')
          .set({
            policyName: entity.attributes.policyName,
            description: entity.attributes.description,
            retentionPeriodDays: entity.attributes.retentionPeriodDays,
            piiRetentionPeriodDays: entity.attributes.piiRetentionPeriodDays,
            legalBasis: entity.attributes.legalBasis,
            appliesToServices:
              entity.attributes.appliesToServices != null
                ? sql`${JSON.stringify(entity.attributes.appliesToServices)}::jsonb`
                : null,
            appliesToEventTypes:
              entity.attributes.appliesToEventTypes != null
                ? sql`${JSON.stringify(entity.attributes.appliesToEventTypes)}::jsonb`
                : null,
            autoDeleteEnabled: entity.attributes.autoDeleteEnabled,
            isDefault: entity.attributes.isDefault,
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
            'policyName',
            'description',
            'retentionPeriodDays',
            'piiRetentionPeriodDays',
            'legalBasis',
            'appliesToServices',
            'appliesToEventTypes',
            'autoDeleteEnabled',
            'isDefault',
            'isActive',
            'createdAt',
            'createdBy',
            'updatedAt',
            'updatedBy',
            'isDeleted',
          ])
          .executeTakeFirstOrThrow();

        return PgRetentionPolicyRepository.mapRowToEntity(result);
      } else {
        // Insert new entity
        const result = await trx
          .insertInto('event_log.retention_policies')
          .values({
            id: entity.id.attributes.value,
            tenantId: entity.attributes.tenantId.attributes.value,
            policyName: entity.attributes.policyName,
            description: entity.attributes.description,
            retentionPeriodDays: entity.attributes.retentionPeriodDays,
            piiRetentionPeriodDays: entity.attributes.piiRetentionPeriodDays,
            legalBasis: entity.attributes.legalBasis,
            appliesToServices:
              entity.attributes.appliesToServices != null
                ? sql`${JSON.stringify(entity.attributes.appliesToServices)}::jsonb`
                : null,
            appliesToEventTypes:
              entity.attributes.appliesToEventTypes != null
                ? sql`${JSON.stringify(entity.attributes.appliesToEventTypes)}::jsonb`
                : null,
            autoDeleteEnabled: entity.attributes.autoDeleteEnabled,
            isDefault: entity.attributes.isDefault,
            isActive: entity.attributes.isActive,
            createdBy: entity.createdBy.attributes.value,
            createdAt: entity.createdAt,
            updatedBy: entity.updatedBy.attributes.value,
            updatedAt: entity.updatedAt,
            isDeleted: entity.isDeleted,
          })
          .returning([
            'id',
            'tenantId',
            'policyName',
            'description',
            'retentionPeriodDays',
            'piiRetentionPeriodDays',
            'legalBasis',
            'appliesToServices',
            'appliesToEventTypes',
            'autoDeleteEnabled',
            'isDefault',
            'isActive',
            'createdAt',
            'createdBy',
            'updatedAt',
            'updatedBy',
            'isDeleted',
          ])
          .executeTakeFirstOrThrow();

        return PgRetentionPolicyRepository.mapRowToEntity(result);
      }
    });
  }

  async findById(id: UUID, tenantId: UUID): Promise<RetentionPolicy | null> {
    const result = await this.db
      .selectFrom('event_log.retention_policies')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? PgRetentionPolicyRepository.mapRowToEntity(result) : null;
  }

  async findMany(criteria: RetentionPolicySearchCriteria, tenantId: UUID): Promise<PaginatedRetentionPolicyResult> {
    let query = this.db
      .selectFrom('event_log.retention_policies')
      .selectAll()
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .orderBy('createdAt', criteria.sortOrder === 'asc' ? 'asc' : 'desc');

    // Apply filters
    if (criteria.policyName !== undefined && criteria.policyName !== null) {
      query = query.where('policyName', 'ilike', `%${criteria.policyName}%`);
    }

    if (criteria.legalBasis !== undefined && criteria.legalBasis !== null) {
      query = query.where('legalBasis', '=', criteria.legalBasis);
    }

    if (criteria.isActive !== undefined && criteria.isActive !== null) {
      query = query.where('isActive', '=', criteria.isActive);
    }

    if (criteria.isDefault !== undefined && criteria.isDefault !== null) {
      query = query.where('isDefault', '=', criteria.isDefault);
    }

    // Handle cursor-based pagination
    if (criteria.cursor !== undefined && criteria.cursor !== null) {
      const cursorDate = new Date(criteria.cursor);
      if (criteria.sortOrder === 'asc') {
        query = query.where('createdAt', '>', cursorDate);
      } else {
        query = query.where('createdAt', '<', cursorDate);
      }
    }

    const limit = Math.min(criteria.limit ?? 50, 100);
    const results = await query.limit(limit + 1).execute();

    const hasNextPage = results.length > limit;
    const items = (hasNextPage ? results.slice(0, -1) : results).map(row =>
      PgRetentionPolicyRepository.mapRowToEntity(row),
    );

    const nextCursor: string | undefined =
      hasNextPage && items.length > 0 ? items[items.length - 1]!.createdAt.toISOString() : undefined;

    // Get total count (this could be optimized with caching)
    const totalCountResult = await this.db
      .selectFrom('event_log.retention_policies')
      .select(eb => eb.fn.count<number>('id').as('count'))
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirstOrThrow();

    const result: PaginatedRetentionPolicyResult = {
      items,
      totalCount: totalCountResult.count,
      hasNextPage,
    };

    if (nextCursor !== undefined && nextCursor !== null && nextCursor !== '') {
      result.nextCursor = nextCursor;
    }

    return result;
  }

  async findDefaultPolicy(tenantId: UUID): Promise<RetentionPolicy | null> {
    const result = await this.db
      .selectFrom('event_log.retention_policies')
      .selectAll()
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDefault', '=', true)
      .where('isActive', '=', true)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? PgRetentionPolicyRepository.mapRowToEntity(result) : null;
  }

  async findApplicablePolicy(tenantId: UUID, service?: string, eventType?: string): Promise<RetentionPolicy | null> {
    let query = this.db
      .selectFrom('event_log.retention_policies')
      .selectAll()
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isActive', '=', true)
      .where('isDeleted', '=', false);

    if (service !== undefined && service !== null) {
      query = query.where(eb =>
        eb.or([
          eb('appliesToServices', 'is', null),
          eb(sql`applies_to_services`, '@>', sql`${JSON.stringify([service])}::jsonb`),
        ]),
      );
    }

    if (eventType !== undefined && eventType !== null) {
      query = query.where(eb =>
        eb.or([
          eb('appliesToEventTypes', 'is', null),
          eb(sql`applies_to_event_types`, '@>', sql`${JSON.stringify([eventType])}::jsonb`),
        ]),
      );
    }

    // Order by specificity: specific policies first, then default
    const result = await query
      .orderBy('isDefault', 'asc') // Non-default (specific) policies first
      .orderBy('createdAt', 'desc') // Most recent first within same specificity
      .executeTakeFirst();

    return result ? PgRetentionPolicyRepository.mapRowToEntity(result) : null;
  }

  private static mapRowToEntity(row: RetentionPolicyRow): RetentionPolicy {
    let appliesToServices: string[] | null = null;
    if (row.appliesToServices !== null) {
      if (Array.isArray(row.appliesToServices)) {
        appliesToServices = row.appliesToServices as string[];
      } else {
        appliesToServices = JSON.parse(row.appliesToServices as string) as string[];
      }
    }

    let appliesToEventTypes: string[] | null = null;
    if (row.appliesToEventTypes !== null) {
      if (Array.isArray(row.appliesToEventTypes)) {
        appliesToEventTypes = row.appliesToEventTypes as string[];
      } else {
        appliesToEventTypes = JSON.parse(row.appliesToEventTypes as string) as string[];
      }
    }

    return RetentionPolicyEntity.create(
      {
        tenantId: new UUIDClass(row.tenantId),
        policyName: row.policyName,
        description: row.description,
        retentionPeriodDays: row.retentionPeriodDays,
        piiRetentionPeriodDays: row.piiRetentionPeriodDays,
        legalBasis: row.legalBasis,
        appliesToServices,
        appliesToEventTypes,
        autoDeleteEnabled: row.autoDeleteEnabled,
        isDefault: row.isDefault,
        isActive: row.isActive,
      },
      {
        id: new UUIDClass(row.id),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        createdBy: new UUIDClass(row.createdBy),
        updatedBy: new UUIDClass(row.updatedBy),
        isDeleted: row.isDeleted,
      },
    );
  }
}
