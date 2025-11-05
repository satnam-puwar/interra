import type {
  CreatePIIClassificationRuleRequest,
  PaginatedPIIClassificationRuleResult,
  PIIClassificationRule,
  PIIClassificationRuleSearchCriteria,
  PIIDetectionMethod,
  PIIMaskingStrategy,
  PIIType,
  UpdatePIIClassificationRuleRequest,
} from '@domain/entities/pii-classification.entity';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import { type UUID } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';
import { sql } from 'kysely';
import type { EventLogDatabase } from '../database/database';

export class KyselyPIIClassificationRuleRepository implements IPIIClassificationRuleRepository {
  constructor(
    private readonly db: Kysely<EventLogDatabase>,
    private readonly systemTenantId: UUID,
  ) {}

  async create(request: CreatePIIClassificationRuleRequest): Promise<PIIClassificationRule> {
    const now = new Date();

    const result = await this.db
      .insertInto('event_log.pii_classification_rules')
      .values({
        tenantId: request.tenantId,
        ruleName: request.ruleName,
        description: request.description,
        fieldPattern: request.fieldPattern,
        valuePattern: request.valuePattern,
        piiType: request.piiType,
        sensitivityLevel: request.sensitivityLevel,
        detectionMethod: request.detectionMethod ?? 'regex',
        maskingStrategy: request.maskingStrategy ?? 'redact',
        appliesToServices: request.appliesToServices
          ? sql`${JSON.stringify(request.appliesToServices)}::jsonb`
          : null,
        appliesToEventTypes: request.appliesToEventTypes
          ? sql`${JSON.stringify(request.appliesToEventTypes)}::jsonb`
          : null,
        confidenceThreshold: request.confidenceThreshold,
        isActive: true,
        priority: request.priority ?? 50,
        createdAt: now,
        createdBy: request.createdBy,
        updatedAt: now,
        updatedBy: request.createdBy,
        isDeleted: false,
      })
      .returning([
        'id',
        'tenantId',
        'ruleName',
        'description',
        'fieldPattern',
        'valuePattern',
        'piiType',
        'sensitivityLevel',
        'detectionMethod',
        'maskingStrategy',
        'appliesToServices',
        'appliesToEventTypes',
        'confidenceThreshold',
        'isActive',
        'priority',
        'createdAt',
        'createdBy',
        'updatedAt',
        'updatedBy',
        'isDeleted',
      ])
      .executeTakeFirstOrThrow();

    return KyselyPIIClassificationRuleRepository.mapToEntity(result);
  }

  async findById(id: string, tenantId: UUID): Promise<PIIClassificationRule | null> {
    const result = await this.db
      .selectFrom('event_log.pii_classification_rules')
      .selectAll()
      .where('id', '=', id)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result != null ? KyselyPIIClassificationRuleRepository.mapToEntity(result) : null;
  }

  async findMany(
    criteria: PIIClassificationRuleSearchCriteria,
    tenantId: UUID,
  ): Promise<PaginatedPIIClassificationRuleResult> {
    let query = this.db
      .selectFrom('event_log.pii_classification_rules')
      .selectAll()
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false);

    // Apply search criteria
    if (criteria.ruleName != null) {
      query = query.where('ruleName', 'ilike', `%${criteria.ruleName}%`);
    }

    if (criteria.piiType) {
      query = query.where('piiType', '=', criteria.piiType);
    }

    if (criteria.detectionMethod) {
      query = query.where('detectionMethod', '=', criteria.detectionMethod);
    }

    if (criteria.maskingStrategy) {
      query = query.where('maskingStrategy', '=', criteria.maskingStrategy);
    }

    if (criteria.sensitivityLevel !== undefined) {
      query = query.where('sensitivityLevel', '=', criteria.sensitivityLevel);
    }

    if (criteria.isActive !== undefined) {
      query = query.where('isActive', '=', criteria.isActive);
    }

    if (criteria.appliesToService != null) {
      query = query.where(eb =>
        eb.or([
          eb('appliesToServices', 'is', null), // null means applies to all services
          eb(
            sql`applies_to_services`,
            '@>',
            sql`${JSON.stringify([criteria.appliesToService])}::jsonb`,
          ),
        ]),
      );
    }

    if (criteria.appliesToEventType != null) {
      query = query.where(eb =>
        eb.or([
          eb('appliesToEventTypes', 'is', null), // null means applies to all event types
          eb(
            sql`applies_to_event_types`,
            '@>',
            sql`${JSON.stringify([criteria.appliesToEventType])}::jsonb`,
          ),
        ]),
      );
    }

    // Add cursor-based pagination if cursor is provided
    if (criteria.cursor != null) {
      query = query.where('id', '>', criteria.cursor);
    }

    // Apply sorting
    const sortOrder = criteria.sortOrder ?? 'asc';
    query = query.orderBy('priority', 'asc').orderBy('id', sortOrder);

    // Apply limit
    const limit = Math.min(criteria.limit ?? 50, 100);
    query = query.limit(limit + 1); // Get one extra to check if there are more results

    const results = await query.execute();
    const rules = results.slice(0, limit).map(KyselyPIIClassificationRuleRepository.mapToEntity);
    const hasNextPage = results.length > limit;
    const nextCursor = hasNextPage && rules.length > 0 ? rules[rules.length - 1].id : '';

    // Get total count for metadata
    let countQuery = this.db
      .selectFrom('event_log.pii_classification_rules')
      .select(eb => eb.fn.countAll().as('count'))
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false);

    // Apply same filters for count
    if (criteria.ruleName != null) {
      countQuery = countQuery.where('ruleName', 'ilike', `%${criteria.ruleName}%`);
    }

    if (criteria.piiType) {
      countQuery = countQuery.where('piiType', '=', criteria.piiType);
    }

    if (criteria.isActive !== undefined) {
      countQuery = countQuery.where('isActive', '=', criteria.isActive);
    }

    const countResult = await countQuery.executeTakeFirstOrThrow();
    const totalCount = Number(countResult.count);

    return {
      items: rules,
      totalCount,
      hasNextPage,
      nextCursor,
    };
  }

  async findApplicableRules(
    tenantId: UUID,
    service: string,
    eventType: string,
  ): Promise<PIIClassificationRule[]> {
    const results = await this.db
      .selectFrom('event_log.pii_classification_rules')
      .selectAll()
      .where(eb =>
        eb.or([
          eb('tenantId', '=', tenantId.attributes.value),
          eb('tenantId', '=', this.systemTenantId.attributes.value),
        ]),
      )
      .where('isActive', '=', true)
      .where('isDeleted', '=', false)
      .where(eb =>
        eb.and([
          // Service filter: null means applies to all services, or service must be in the list
          eb.or([
            eb('appliesToServices', 'is', null),
            eb(sql`applies_to_services`, '@>', sql`${JSON.stringify([service])}::jsonb`),
          ]),
          // Event type filter: null means applies to all event types, or event type must be in the list
          eb.or([
            eb('appliesToEventTypes', 'is', null),
            eb(sql`applies_to_event_types`, '@>', sql`${JSON.stringify([eventType])}::jsonb`),
          ]),
        ]),
      )
      .orderBy('priority', 'asc')
      .orderBy('createdAt', 'asc')
      .execute();

    return results.map(KyselyPIIClassificationRuleRepository.mapToEntity);
  }

  async update(
    id: string,
    updates: UpdatePIIClassificationRuleRequest,
    tenantId: UUID,
  ): Promise<PIIClassificationRule> {
    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
      updatedBy: updates.updatedBy,
    };

    // Only update fields that are provided
    if (updates.ruleName !== undefined) updateData.ruleName = updates.ruleName;
    if (updates.description !== undefined) updateData.description = updates.description;
    if (updates.fieldPattern !== undefined) updateData.fieldPattern = updates.fieldPattern;
    if (updates.valuePattern !== undefined) updateData.valuePattern = updates.valuePattern;
    if (updates.piiType !== undefined) updateData.piiType = updates.piiType;
    if (updates.sensitivityLevel !== undefined)
      updateData.sensitivityLevel = updates.sensitivityLevel;
    if (updates.detectionMethod !== undefined) updateData.detectionMethod = updates.detectionMethod;
    if (updates.maskingStrategy !== undefined) updateData.maskingStrategy = updates.maskingStrategy;
    if (updates.confidenceThreshold !== undefined)
      updateData.confidenceThreshold = updates.confidenceThreshold;
    if (updates.isActive !== undefined) updateData.isActive = updates.isActive;
    if (updates.priority !== undefined) updateData.priority = updates.priority;

    if (updates.appliesToServices !== undefined) {
      updateData.appliesToServices =
        updates.appliesToServices !== null && updates.appliesToServices !== undefined
          ? sql`${JSON.stringify(updates.appliesToServices)}::jsonb`
          : null;
    }

    if (updates.appliesToEventTypes !== undefined) {
      updateData.appliesToEventTypes =
        updates.appliesToEventTypes !== null && updates.appliesToEventTypes !== undefined
          ? sql`${JSON.stringify(updates.appliesToEventTypes)}::jsonb`
          : null;
    }

    const result = await this.db
      .updateTable('event_log.pii_classification_rules')
      .set(updateData)
      .where('id', '=', id)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .returning([
        'id',
        'tenantId',
        'ruleName',
        'description',
        'fieldPattern',
        'valuePattern',
        'piiType',
        'sensitivityLevel',
        'detectionMethod',
        'maskingStrategy',
        'appliesToServices',
        'appliesToEventTypes',
        'confidenceThreshold',
        'isActive',
        'priority',
        'createdAt',
        'createdBy',
        'updatedAt',
        'updatedBy',
        'isDeleted',
      ])
      .executeTakeFirstOrThrow();

    return KyselyPIIClassificationRuleRepository.mapToEntity(result);
  }

  async softDelete(id: string, tenantId: UUID, deletedBy: string): Promise<void> {
    await this.db
      .updateTable('event_log.pii_classification_rules')
      .set({
        isDeleted: true,
        updatedAt: new Date(),
        updatedBy: deletedBy,
      })
      .where('id', '=', id)
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirstOrThrow();
  }

  async deactivate(id: string, tenantId: UUID, updatedBy: string): Promise<void> {
    const result = await this.db
      .updateTable('event_log.pii_classification_rules')
      .set({
        isActive: false,
        updatedAt: new Date(),
        updatedBy,
      })
      .where('id', '=', id)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isActive', '=', true)
      .executeTakeFirst();

    if (result.numUpdatedRows === 0n) {
      throw new Error(
        `Active PII classification rule with id ${id} not found for tenant ${tenantId.attributes.value}`,
      );
    }
  }

  private static mapToEntity(row: Record<string, unknown>): PIIClassificationRule {
    return {
      id: row.id as string,
      tenantId: row.tenantId as string,
      ruleName: row.ruleName as string,
      description: row.description as string,
      fieldPattern: row.fieldPattern as string,
      valuePattern: row.valuePattern as string | null,
      piiType: row.piiType as PIIType,
      sensitivityLevel: row.sensitivityLevel as number,
      detectionMethod: row.detectionMethod as PIIDetectionMethod,
      maskingStrategy: row.maskingStrategy as PIIMaskingStrategy,
      appliesToServices:
        row.appliesToServices != null ? JSON.parse(row.appliesToServices as string) : null,
      appliesToEventTypes:
        row.appliesToEventTypes != null ? JSON.parse(row.appliesToEventTypes as string) : null,
      confidenceThreshold: row.confidenceThreshold as number,
      isActive: row.isActive as boolean,
      priority: row.priority as number,
      createdAt: row.createdAt as Date,
      createdBy: row.createdBy as string,
      updatedAt: row.updatedAt as Date,
      updatedBy: row.updatedBy as string,
      isDeleted: row.isDeleted as boolean,
    };
  }
}
