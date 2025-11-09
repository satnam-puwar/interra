import type {
  PaginatedPIIClassificationRuleResult,
  PIIClassificationRule,
  PIIClassificationRuleAttributes,
  PIIClassificationRuleSearchCriteria,
  PIIDetectionMethod,
  PIIMaskingStrategy,
  PIIType,
} from '@domain/entities/pii-classification.entity';
import { PIIClassificationRule as PIIClassificationRuleEntity } from '@domain/entities/pii-classification.entity';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import { type EntityMetadata } from '@intterra/shared-domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';
import { sql } from 'kysely';
import type { EventLogDatabase } from '../database/database';

export class PgPIIClassificationRuleRepository implements IPIIClassificationRuleRepository {
  constructor(
    private readonly db: Kysely<EventLogDatabase>,
    private readonly systemTenantId: UUID,
  ) {}

  async create(attributes: PIIClassificationRuleAttributes, metadata: EntityMetadata): Promise<PIIClassificationRule> {
    const now = metadata.createdAt ?? new Date();

    const result = await this.db
      .insertInto('event_log.pii_classification_rules')
      .values({
        id: metadata.id?.attributes.value,
        tenantId: attributes.tenantId.attributes.value,
        ruleName: attributes.ruleName,
        description: attributes.description,
        fieldPattern: attributes.fieldPattern,
        valuePattern: attributes.valuePattern,
        piiType: attributes.piiType,
        sensitivityLevel: attributes.sensitivityLevel,
        detectionMethod: attributes.detectionMethod ?? 'regex',
        maskingStrategy: attributes.maskingStrategy ?? 'redact',
        appliesToServices:
          attributes.appliesToServices != null ? sql`${JSON.stringify(attributes.appliesToServices)}::jsonb` : null,
        appliesToEventTypes:
          attributes.appliesToEventTypes != null ? sql`${JSON.stringify(attributes.appliesToEventTypes)}::jsonb` : null,
        confidenceThreshold: attributes.confidenceThreshold,
        isActive: attributes.isActive,
        priority: attributes.priority,
        createdAt: now,
        createdBy: metadata.createdBy.attributes.value,
        updatedAt: metadata.updatedAt ?? now,
        updatedBy: metadata.updatedBy.attributes.value,
        isDeleted: metadata.isDeleted ?? false,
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

    return PgPIIClassificationRuleRepository.mapRowToEntity(result);
  }

  async findById(id: UUID, tenantId: UUID): Promise<PIIClassificationRule | null> {
    const result = await this.db
      .selectFrom('event_log.pii_classification_rules')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result != null ? PgPIIClassificationRuleRepository.mapRowToEntity(result) : null;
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
          eb(sql`applies_to_services`, '@>', sql`${JSON.stringify([criteria.appliesToService])}::jsonb`),
        ]),
      );
    }

    if (criteria.appliesToEventType != null) {
      query = query.where(eb =>
        eb.or([
          eb('appliesToEventTypes', 'is', null), // null means applies to all event types
          eb(sql`applies_to_event_types`, '@>', sql`${JSON.stringify([criteria.appliesToEventType])}::jsonb`),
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
    const rules = results.slice(0, limit).map(row => PgPIIClassificationRuleRepository.mapRowToEntity(row));
    const hasNextPage = results.length > limit;
    const nextCursor = hasNextPage && rules.length > 0 ? rules[rules.length - 1].id.attributes.value : '';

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

  async findApplicableRules(tenantId: UUID, service: string, eventType: string): Promise<PIIClassificationRule[]> {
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

    return results.map(row => PgPIIClassificationRuleRepository.mapRowToEntity(row));
  }

  async update(
    id: UUID,
    updates: Partial<PIIClassificationRuleAttributes>,
    tenantId: UUID,
    userId: UUID,
  ): Promise<PIIClassificationRule> {
    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
      updatedBy: userId.attributes.value,
    };

    // Only update fields that are provided
    if (updates.ruleName !== undefined) updateData.ruleName = updates.ruleName;
    if (updates.description !== undefined) updateData.description = updates.description;
    if (updates.fieldPattern !== undefined) updateData.fieldPattern = updates.fieldPattern;
    if (updates.valuePattern !== undefined) updateData.valuePattern = updates.valuePattern;
    if (updates.piiType !== undefined) updateData.piiType = updates.piiType;
    if (updates.sensitivityLevel !== undefined) updateData.sensitivityLevel = updates.sensitivityLevel;
    if (updates.detectionMethod !== undefined) updateData.detectionMethod = updates.detectionMethod;
    if (updates.maskingStrategy !== undefined) updateData.maskingStrategy = updates.maskingStrategy;
    if (updates.confidenceThreshold !== undefined) updateData.confidenceThreshold = updates.confidenceThreshold;
    if (updates.isActive !== undefined) updateData.isActive = updates.isActive;
    if (updates.priority !== undefined) updateData.priority = updates.priority;

    if (updates.appliesToServices !== undefined) {
      updateData.appliesToServices =
        updates.appliesToServices != null ? sql`${JSON.stringify(updates.appliesToServices)}::jsonb` : null;
    }

    if (updates.appliesToEventTypes !== undefined) {
      updateData.appliesToEventTypes =
        updates.appliesToEventTypes != null ? sql`${JSON.stringify(updates.appliesToEventTypes)}::jsonb` : null;
    }

    const result = await this.db
      .updateTable('event_log.pii_classification_rules')
      .set(updateData)
      .where('id', '=', id.attributes.value)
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

    return PgPIIClassificationRuleRepository.mapRowToEntity(result);
  }

  async softDelete(id: UUID, tenantId: UUID, userId: UUID): Promise<void> {
    await this.db
      .updateTable('event_log.pii_classification_rules')
      .set({
        isDeleted: true,
        updatedAt: new Date(),
        updatedBy: userId.attributes.value,
      })
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirstOrThrow();
  }

  async deactivate(id: UUID, tenantId: UUID, userId: UUID): Promise<void> {
    const result = await this.db
      .updateTable('event_log.pii_classification_rules')
      .set({
        isActive: false,
        updatedAt: new Date(),
        updatedBy: userId.attributes.value,
      })
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isActive', '=', true)
      .executeTakeFirst();

    if (result.numUpdatedRows === 0n) {
      throw new Error(
        `Active PII classification rule with id ${id.attributes.value} not found for tenant ${tenantId.attributes.value}`,
      );
    }
  }

  private static mapRowToEntity(row: Record<string, unknown>): PIIClassificationRule {
    const attributes: PIIClassificationRuleAttributes = {
      tenantId: new UUID(row.tenantId as string),
      ruleName: row.ruleName as string,
      description: row.description as string | null,
      fieldPattern: row.fieldPattern as string,
      valuePattern: row.valuePattern as string | null,
      piiType: row.piiType as PIIType,
      sensitivityLevel: row.sensitivityLevel as number,
      detectionMethod: row.detectionMethod as PIIDetectionMethod,
      maskingStrategy: row.maskingStrategy as PIIMaskingStrategy,
      appliesToServices: row.appliesToServices != null ? JSON.parse(row.appliesToServices as string) : null,
      appliesToEventTypes: row.appliesToEventTypes != null ? JSON.parse(row.appliesToEventTypes as string) : null,
      confidenceThreshold: row.confidenceThreshold as number | null,
      isActive: row.isActive as boolean,
      priority: row.priority as number,
    };

    const metadata: EntityMetadata = {
      id: new UUID(row.id as string),
      createdAt: row.createdAt as Date,
      createdBy: new UUID(row.createdBy as string),
      updatedAt: row.updatedAt as Date,
      updatedBy: new UUID(row.updatedBy as string),
      isDeleted: row.isDeleted as boolean,
    };

    return PIIClassificationRuleEntity.create(attributes, metadata);
  }
}
