import type {
  CreateRetentionPolicyRequest,
  PaginatedRetentionPolicyResult,
  RetentionPolicy,
  RetentionPolicySearchCriteria,
  UpdateRetentionPolicyRequest,
} from '@domain/entities/retention-policy.entity';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';
import { sql } from 'kysely';
import { v4 as uuidv4 } from 'uuid';
import type { EventLogDatabase } from '../database/database';

type RetentionPolicyRow = {
  id: string;
  tenantId: string;
  policyName: string;
  description: string | null;
  retentionPeriodDays: number;
  piiRetentionPeriodDays: number | null;
  legalBasis: string | null;
  // JSONB stored as string
  appliesToServices: string | null;
  // JSONB stored as string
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

export class KyselyRetentionPolicyRepository implements IRetentionPolicyRepository {
  constructor(private readonly db: Kysely<EventLogDatabase>) {}

  async create(request: CreateRetentionPolicyRequest): Promise<RetentionPolicy> {
    const id = uuidv4();
    const now = new Date();

    // If this is being set as default, unset any existing default for the tenant
    if (request.isDefault === true) {
      await this.db
        .updateTable('event_log.retention_policies')
        .set({
          isDefault: false,
          updatedAt: now,
          updatedBy: request.createdBy,
        })
        .where('tenantId', '=', request.tenantId)
        .where('isDefault', '=', true)
        .where('isDeleted', '=', false)
        .execute();
    }

    const result = await this.db
      .insertInto('event_log.retention_policies')
      .values({
        id,
        tenantId: request.tenantId,
        policyName: request.policyName,
        description: request.description ?? null,
        retentionPeriodDays: request.retentionPeriodDays,
        piiRetentionPeriodDays: request.piiRetentionPeriodDays ?? null,
        legalBasis: request.legalBasis ?? null,
        appliesToServices: request.appliesToServices
          ? sql`${JSON.stringify(request.appliesToServices)}::jsonb`
          : null,
        appliesToEventTypes: request.appliesToEventTypes
          ? sql`${JSON.stringify(request.appliesToEventTypes)}::jsonb`
          : null,
        autoDeleteEnabled: request.autoDeleteEnabled ?? true,
        isDefault: request.isDefault ?? false,
        isActive: true,
        createdBy: request.createdBy,
        createdAt: now,
        updatedBy: request.createdBy,
        updatedAt: now,
        isDeleted: false,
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

    return KyselyRetentionPolicyRepository.mapRowToEntity(result);
  }

  async findById(id: string, tenantId: UUID): Promise<RetentionPolicy | null> {
    const result = await this.db
      .selectFrom('event_log.retention_policies')
      .selectAll()
      .where('id', '=', id)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? KyselyRetentionPolicyRepository.mapRowToEntity(result) : null;
  }

  async findMany(
    criteria: RetentionPolicySearchCriteria,
    tenantId: UUID,
  ): Promise<PaginatedRetentionPolicyResult> {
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
      KyselyRetentionPolicyRepository.mapRowToEntity(row),
    );

    const nextCursor: string | undefined =
      hasNextPage && items.length > 0
        ? items[items.length - 1]!.createdAt.toISOString()
        : undefined;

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

    return result ? KyselyRetentionPolicyRepository.mapRowToEntity(result) : null;
  }

  async findApplicablePolicy(
    tenantId: UUID,
    service?: string,
    eventType?: string,
  ): Promise<RetentionPolicy | null> {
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

    return result ? KyselyRetentionPolicyRepository.mapRowToEntity(result) : null;
  }

  async update(
    id: string,
    updates: UpdateRetentionPolicyRequest,
    tenantId: UUID,
  ): Promise<RetentionPolicy> {
    const now = new Date();

    // If this is being set as default, unset any existing default for the tenant
    if (updates.isDefault === true) {
      await this.db
        .updateTable('event_log.retention_policies')
        .set({
          isDefault: false,
          updatedAt: now,
          updatedBy: updates.updatedBy,
        })
        .where('tenantId', '=', tenantId.attributes.value)
        .where('isDefault', '=', true)
        .where('id', '!=', id)
        .where('isDeleted', '=', false)
        .execute();
    }

    const result = await this.db
      .updateTable('event_log.retention_policies')
      .set({
        ...(updates.policyName !== undefined && { policyName: updates.policyName }),
        ...(updates.description !== undefined && { description: updates.description }),
        ...(updates.retentionPeriodDays !== undefined && {
          retentionPeriodDays: updates.retentionPeriodDays,
        }),
        ...(updates.piiRetentionPeriodDays !== undefined && {
          piiRetentionPeriodDays: updates.piiRetentionPeriodDays,
        }),
        ...(updates.legalBasis !== undefined && { legalBasis: updates.legalBasis }),
        ...(updates.appliesToServices !== undefined && {
          appliesToServices:
            updates.appliesToServices !== null && updates.appliesToServices !== undefined
              ? sql`${JSON.stringify(updates.appliesToServices)}::jsonb`
              : null,
        }),
        ...(updates.appliesToEventTypes !== undefined && {
          appliesToEventTypes:
            updates.appliesToEventTypes !== null && updates.appliesToEventTypes !== undefined
              ? sql`${JSON.stringify(updates.appliesToEventTypes)}::jsonb`
              : null,
        }),
        ...(updates.autoDeleteEnabled !== undefined && {
          autoDeleteEnabled: updates.autoDeleteEnabled,
        }),
        ...(updates.isDefault !== undefined && { isDefault: updates.isDefault }),
        updatedAt: now,
        updatedBy: updates.updatedBy,
      })
      .where('id', '=', id)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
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

    return KyselyRetentionPolicyRepository.mapRowToEntity(result);
  }

  async setAsDefault(id: string, tenantId: UUID, updatedBy: string): Promise<void> {
    const now = new Date();

    // Start transaction to ensure atomicity
    await this.db.transaction().execute(async trx => {
      // First, unset any existing default
      await trx
        .updateTable('event_log.retention_policies')
        .set({
          isDefault: false,
          updatedAt: now,
          updatedBy,
        })
        .where('tenantId', '=', tenantId.attributes.value)
        .where('isDefault', '=', true)
        .where('isDeleted', '=', false)
        .execute();

      // Then set the new default
      await trx
        .updateTable('event_log.retention_policies')
        .set({
          isDefault: true,
          updatedAt: now,
          updatedBy,
        })
        .where('id', '=', id)
        .where('tenantId', '=', tenantId.attributes.value)
        .where('isDeleted', '=', false)
        .executeTakeFirstOrThrow();
    });
  }

  async deactivate(id: string, tenantId: UUID, updatedBy: string): Promise<void> {
    await this.db
      .updateTable('event_log.retention_policies')
      .set({
        isActive: false,
        isDefault: false, // Can't be default if inactive
        updatedAt: new Date(),
        updatedBy,
      })
      .where('id', '=', id)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirstOrThrow();
  }

  async softDelete(id: string, tenantId: UUID, updatedBy: string): Promise<void> {
    await this.db
      .updateTable('event_log.retention_policies')
      .set({
        isDeleted: true,
        isActive: false,
        isDefault: false, // Can't be default if deleted
        updatedAt: new Date(),
        updatedBy,
      })
      .where('id', '=', id)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirstOrThrow();
  }

  private static mapRowToEntity(row: RetentionPolicyRow): RetentionPolicy {
    const entity: RetentionPolicy = {
      id: row.id,
      tenantId: row.tenantId,
      policyName: row.policyName,
      retentionPeriodDays: row.retentionPeriodDays,
      autoDeleteEnabled: row.autoDeleteEnabled,
      isDefault: row.isDefault,
      isActive: row.isActive,
      createdAt: row.createdAt,
      createdBy: row.createdBy,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
      isDeleted: row.isDeleted,
    };

    if (row.description !== null) {
      entity.description = row.description;
    }

    if (row.piiRetentionPeriodDays !== null) {
      entity.piiRetentionPeriodDays = row.piiRetentionPeriodDays;
    }

    if (row.legalBasis !== null) {
      entity.legalBasis = row.legalBasis;
    }

    if (row.appliesToServices !== null) {
      if (Array.isArray(row.appliesToServices)) {
        entity.appliesToServices = row.appliesToServices as string[];
      } else {
        entity.appliesToServices = JSON.parse(row.appliesToServices as string) as string[];
      }
    }

    if (row.appliesToEventTypes !== null) {
      if (Array.isArray(row.appliesToEventTypes)) {
        entity.appliesToEventTypes = row.appliesToEventTypes as string[];
      } else {
        entity.appliesToEventTypes = JSON.parse(row.appliesToEventTypes as string) as string[];
      }
    }

    return entity;
  }
}
