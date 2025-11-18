import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';
import { WorkflowConfig } from '@domain/entities/workflow-config.entity';
import type {
  IWorkflowConfigRepository,
  PaginatedResult,
  WorkflowSearchCriteria,
} from '@domain/repositories/workflow-config.repo.interface';
import type { ETLDatabase, WorkflowConfigRow } from '../database/database';

export class PgWorkflowConfigRepository implements IWorkflowConfigRepository {
  constructor(private readonly db: Kysely<ETLDatabase>) {}

  async save(entity: WorkflowConfig): Promise<WorkflowConfig> {
    const existing = await this.db
      .selectFrom('etl.workflow_configs')
      .select(['id', 'integrationProfileId'])
      .where('id', '=', entity.id.attributes.value)
      .executeTakeFirst();

    if (existing) {
      if (
        existing.integrationProfileId !== entity.attributes.integrationProfileId.attributes.value
      ) {
        throw new BadValueError(
          'Integration profile mismatch: cannot save entity for a different profile',
        );
      }

      const result = await this.db
        .updateTable('etl.workflow_configs')
        .set({
          name: entity.attributes.name,
          description: entity.attributes.description,
          type: entity.attributes.type,
          status: entity.attributes.status,
          temporalWorkflowId: entity.attributes.temporalWorkflowId,
          scheduleId: entity.attributes.scheduleId,
          config: JSON.stringify(entity.attributes.config),
          lastRunAt: entity.attributes.lastRunAt,
          nextRunAt: entity.attributes.nextRunAt,
          updatedAt: entity.updatedAt,
          updatedBy: entity.updatedBy.attributes.value,
          isDeleted: entity.isDeleted,
        })
        .where('id', '=', entity.id.attributes.value)
        .where('integrationProfileId', '=', entity.attributes.integrationProfileId.attributes.value)
        .returning([
          'id',
          'integrationProfileId',
          'name',
          'description',
          'type',
          'status',
          'temporalWorkflowId',
          'scheduleId',
          'config',
          'lastRunAt',
          'nextRunAt',
          'createdAt',
          'updatedAt',
          'createdBy',
          'updatedBy',
          'isDeleted',
        ])
        .executeTakeFirstOrThrow();

      return this.mapToEntity(result);
    } else {
      const result = await this.db
        .insertInto('etl.workflow_configs')
        .values({
          id: entity.id.attributes.value,
          integrationProfileId: entity.attributes.integrationProfileId.attributes.value,
          tenantId: null, // deprecated, will be removed
          name: entity.attributes.name,
          description: entity.attributes.description,
          type: entity.attributes.type,
          status: entity.attributes.status,
          temporalWorkflowId: entity.attributes.temporalWorkflowId,
          scheduleId: entity.attributes.scheduleId,
          config: JSON.stringify(entity.attributes.config),
          lastRunAt: entity.attributes.lastRunAt,
          nextRunAt: entity.attributes.nextRunAt,
          createdAt: entity.createdAt,
          updatedAt: entity.updatedAt,
          createdBy: entity.createdBy.attributes.value,
          updatedBy: entity.updatedBy.attributes.value,
          isDeleted: entity.isDeleted,
        })
        .returning([
          'id',
          'integrationProfileId',
          'name',
          'description',
          'type',
          'status',
          'temporalWorkflowId',
          'scheduleId',
          'config',
          'lastRunAt',
          'nextRunAt',
          'createdAt',
          'updatedAt',
          'createdBy',
          'updatedBy',
          'isDeleted',
        ])
        .executeTakeFirstOrThrow();

      return this.mapToEntity(result);
    }
  }

  async findById(id: UUID): Promise<WorkflowConfig | null> {
    const result = await this.db
      .selectFrom('etl.workflow_configs')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  async findByIntegrationProfileId(profileId: UUID): Promise<WorkflowConfig[]> {
    const results = await this.db
      .selectFrom('etl.workflow_configs')
      .selectAll()
      .where('integrationProfileId', '=', profileId.attributes.value)
      .where('isDeleted', '=', false)
      .orderBy('createdAt', 'desc')
      .execute();

    return results.map((row) => this.mapToEntity(row));
  }

  async findByTemporalWorkflowId(temporalWorkflowId: string): Promise<WorkflowConfig | null> {
    const result = await this.db
      .selectFrom('etl.workflow_configs')
      .selectAll()
      .where('temporalWorkflowId', '=', temporalWorkflowId)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  async findMany(criteria: WorkflowSearchCriteria, tenantId: UUID): Promise<PaginatedResult<WorkflowConfig>> {
    const { page = 1, limit = 10, status, type } = criteria;
    const offset = (page - 1) * limit;

    // Join with integration_profiles to filter by tenant
    let query = this.db
      .selectFrom('etl.workflow_configs as wc')
      .innerJoin('etl.integration_profiles as ip', 'wc.integrationProfileId', 'ip.id')
      .selectAll('wc')
      .where('ip.tenantId', '=', tenantId.attributes.value)
      .where('wc.isDeleted', '=', false);

    if (status) {
      query = query.where('wc.status', '=', status as WorkflowConfig['attributes']['status']);
    }

    if (type) {
      query = query.where('wc.type', '=', type as WorkflowConfig['attributes']['type']);
    }

    const [results, countResult] = await Promise.all([
      query.orderBy('wc.createdAt', 'desc').limit(limit).offset(offset).execute(),
      this.db
        .selectFrom('etl.workflow_configs as wc')
        .innerJoin('etl.integration_profiles as ip', 'wc.integrationProfileId', 'ip.id')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('ip.tenantId', '=', tenantId.attributes.value)
        .where('wc.isDeleted', '=', false)
        .executeTakeFirstOrThrow(),
    ]);

    return {
      data: results.map((row) => this.mapToEntity(row)),
      total: Number(countResult.count),
      page,
      limit,
    };
  }

  private mapToEntity(row: WorkflowConfigRow): WorkflowConfig {
    if (!row.integrationProfileId) {
      throw new Error('WorkflowConfig must have an integrationProfileId');
    }

    return WorkflowConfig.create(
      {
        integrationProfileId: new UUID(row.integrationProfileId),
        name: row.name,
        description: row.description,
        type: row.type,
        status: row.status,
        temporalWorkflowId: row.temporalWorkflowId,
        scheduleId: row.scheduleId,
        config: (row.config as Record<string, unknown>) ?? {},
        lastRunAt: row.lastRunAt,
        nextRunAt: row.nextRunAt,
      },
      {
        id: new UUID(row.id),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        createdBy: new UUID(row.createdBy),
        updatedBy: new UUID(row.updatedBy),
        isDeleted: row.isDeleted ?? false,
      },
    );
  }
}
