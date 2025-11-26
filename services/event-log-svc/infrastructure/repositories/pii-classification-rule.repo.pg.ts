import type {
  PaginatedResult,
  PIIClassificationRule,
  PIIClassificationRuleSearchCriteria,
  PIIDetectionMethod,
  PIIMaskingStrategy,
  PIIType,
} from '@domain/entities';
import { PIIClassificationRule as PIIClassificationRuleEntity } from '@domain/entities/pii-classification.entity';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { EventLogDatabase } from '@infrastructure/database/database';
import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';
import { sql } from 'kysely';

export class PgPIIClassificationRuleRepository implements IPIIClassificationRuleRepository {
  constructor(
    private readonly db: Kysely<EventLogDatabase>,
    private readonly systemTenantId: UUID,
  ) {}

  async save(rule: PIIClassificationRule): Promise<PIIClassificationRule> {
    // Check if the rule already exists in the database
    const existing = await this.db
      .selectFrom('event_log.pii_classification_rules')
      .select(['id', 'tenantId'])
      .where('id', '=', rule.id.attributes.value)
      .where('tenantId', '=', rule.attributes.tenantId.attributes.value)
      .executeTakeFirst();

    if (existing != null) {
      if (existing.tenantId !== rule.attributes.tenantId.attributes.value) {
        throw new BadValueError('Tenant ID mismatch on update');
      }
      // UPDATE existing rule
      const result = await this.db
        .updateTable('event_log.pii_classification_rules')
        .set({
          ruleName: rule.attributes.ruleName,
          description: rule.attributes.description,
          fieldPattern: rule.attributes.fieldPattern,
          valuePattern: rule.attributes.valuePattern,
          piiType: rule.attributes.piiType,
          sensitivityLevel: rule.attributes.sensitivityLevel,
          detectionMethod: rule.attributes.detectionMethod,
          maskingStrategy: rule.attributes.maskingStrategy,
          appliesToServices:
            rule.attributes.appliesToServices != null
              ? sql`${JSON.stringify(rule.attributes.appliesToServices)}::jsonb`
              : null,
          appliesToEventTypes:
            rule.attributes.appliesToEventTypes != null
              ? sql`${JSON.stringify(rule.attributes.appliesToEventTypes)}::jsonb`
              : null,
          confidenceThreshold: rule.attributes.confidenceThreshold,
          isActive: rule.attributes.isActive,
          priority: rule.attributes.priority,
          updatedAt: rule.updatedAt,
          updatedBy: rule.updatedBy.attributes.value,
          isDeleted: rule.isDeleted,
        })
        .where('id', '=', rule.id.attributes.value)
        .where('tenantId', '=', rule.attributes.tenantId.attributes.value)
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
    } else {
      // INSERT new rule
      const result = await this.db
        .insertInto('event_log.pii_classification_rules')
        .values({
          id: rule.id.attributes.value,
          tenantId: rule.attributes.tenantId.attributes.value,
          ruleName: rule.attributes.ruleName,
          description: rule.attributes.description,
          fieldPattern: rule.attributes.fieldPattern,
          valuePattern: rule.attributes.valuePattern,
          piiType: rule.attributes.piiType,
          sensitivityLevel: rule.attributes.sensitivityLevel,
          detectionMethod: rule.attributes.detectionMethod,
          maskingStrategy: rule.attributes.maskingStrategy,
          appliesToServices:
            rule.attributes.appliesToServices != null
              ? sql`${JSON.stringify(rule.attributes.appliesToServices)}::jsonb`
              : null,
          appliesToEventTypes:
            rule.attributes.appliesToEventTypes != null
              ? sql`${JSON.stringify(rule.attributes.appliesToEventTypes)}::jsonb`
              : null,
          confidenceThreshold: rule.attributes.confidenceThreshold,
          isActive: rule.attributes.isActive,
          priority: rule.attributes.priority,
          createdAt: rule.createdAt,
          createdBy: rule.createdBy.attributes.value,
          updatedAt: rule.updatedAt,
          updatedBy: rule.updatedBy.attributes.value,
          isDeleted: rule.isDeleted,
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
  ): Promise<PaginatedResult<PIIClassificationRule>> {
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
      data: rules,
      pagination: {
        limit: limit,
        hasMore: hasNextPage,
        nextCursor,
        totalCount,
      },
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

  private static mapRowToEntity(row: Record<string, unknown>): PIIClassificationRule {
    return PIIClassificationRuleEntity.create(
      {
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
      },
      {
        id: new UUID(row.id as string),
        createdAt: row.createdAt as Date,
        createdBy: new UUID(row.createdBy as string),
        updatedAt: row.updatedAt as Date,
        updatedBy: new UUID(row.updatedBy as string),
        isDeleted: row.isDeleted as boolean,
      },
    );
  }
}
