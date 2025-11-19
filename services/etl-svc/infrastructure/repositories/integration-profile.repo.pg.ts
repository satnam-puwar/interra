import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';
import {
  IntegrationProfile,
  IntegrationProfileType,
  DestinationService,
  DataSourceType,
  ScheduleType,
  type DatabaseConfig,
  type WebServiceConfig,
  type ESRIServiceConfig,
  type FileLocationConfig,
  type ScheduleConfig,
} from '@domain/entities/integration-profile.entity';
import type {
  IIntegrationProfileRepository,
  PaginatedResult,
  IntegrationProfileSearchCriteria,
} from '@domain/repositories/integration-profile.repo.interface';
import type { ETLDatabase, IntegrationProfileRow } from '../database/database';

export class PgIntegrationProfileRepository implements IIntegrationProfileRepository {
  constructor(private readonly db: Kysely<ETLDatabase>) {}

  async save(entity: IntegrationProfile): Promise<IntegrationProfile> {
    const existing = await this.db
      .selectFrom('etl.integration_profiles')
      .select(['id', 'tenantId'])
      .where('id', '=', entity.id.attributes.value)
      .executeTakeFirst();

    if (existing) {
      if (existing.tenantId !== entity.attributes.tenantId.attributes.value) {
        throw new BadValueError('Tenant mismatch: cannot save entity for a different tenant');
      }

      const result = await this.db
        .updateTable('etl.integration_profiles')
        .set({
          type: entity.attributes.type,
          isActive: entity.attributes.isActive,
          credentials: JSON.stringify(entity.attributes.credentials),
          destinationService: entity.attributes.destinationService ?? null,
          profileName: entity.attributes.profileName ?? null,
          dataSourceType: entity.attributes.dataSourceType ?? null,
          dbConfig: entity.attributes.dbConfig ? JSON.stringify(entity.attributes.dbConfig) : null,
          webServiceConfig: entity.attributes.webServiceConfig ? JSON.stringify(entity.attributes.webServiceConfig) : null,
          esriConfig: entity.attributes.esriConfig ? JSON.stringify(entity.attributes.esriConfig) : null,
          fileLocationConfig: entity.attributes.fileLocationConfig ? JSON.stringify(entity.attributes.fileLocationConfig) : null,
          scheduleType: entity.attributes.scheduleType ?? null,
          scheduleConfig: entity.attributes.scheduleConfig ? JSON.stringify(entity.attributes.scheduleConfig) : null,
          temporalWorkflowId: entity.attributes.temporalWorkflowId ?? null,
          temporalScheduleId: entity.attributes.temporalScheduleId ?? null,
          workflowStatus: entity.attributes.workflowStatus ?? null,
          lastRunAt: entity.attributes.lastRunAt ?? null,
          nextRunAt: entity.attributes.nextRunAt ?? null,
          updatedAt: entity.updatedAt,
          updatedBy: entity.updatedBy.attributes.value,
          isDeleted: entity.isDeleted,
        })
        .where('id', '=', entity.id.attributes.value)
        .where('tenantId', '=', entity.attributes.tenantId.attributes.value)
        .returning([
          'id',
          'tenantId',
          'type',
          'isActive',
          'credentials',
          'destinationService',
          'profileName',
          'dataSourceType',
          'dbConfig',
          'webServiceConfig',
          'esriConfig',
          'fileLocationConfig',
          'scheduleType',
          'scheduleConfig',
          'temporalWorkflowId',
          'temporalScheduleId',
          'workflowStatus',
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
        .insertInto('etl.integration_profiles')
        .values({
          id: entity.id.attributes.value,
          tenantId: entity.attributes.tenantId.attributes.value,
          type: entity.attributes.type,
          isActive: entity.attributes.isActive,
          credentials: JSON.stringify(entity.attributes.credentials),
          destinationService: entity.attributes.destinationService ?? null,
          profileName: entity.attributes.profileName ?? null,
          dataSourceType: entity.attributes.dataSourceType ?? null,
          dbConfig: entity.attributes.dbConfig ? JSON.stringify(entity.attributes.dbConfig) : null,
          webServiceConfig: entity.attributes.webServiceConfig ? JSON.stringify(entity.attributes.webServiceConfig) : null,
          esriConfig: entity.attributes.esriConfig ? JSON.stringify(entity.attributes.esriConfig) : null,
          fileLocationConfig: entity.attributes.fileLocationConfig ? JSON.stringify(entity.attributes.fileLocationConfig) : null,
          scheduleType: entity.attributes.scheduleType ?? null,
          scheduleConfig: entity.attributes.scheduleConfig ? JSON.stringify(entity.attributes.scheduleConfig) : null,
          temporalWorkflowId: entity.attributes.temporalWorkflowId ?? null,
          temporalScheduleId: entity.attributes.temporalScheduleId ?? null,
          workflowStatus: entity.attributes.workflowStatus ?? null,
          lastRunAt: entity.attributes.lastRunAt ?? null,
          nextRunAt: entity.attributes.nextRunAt ?? null,
          createdAt: entity.createdAt,
          updatedAt: entity.updatedAt,
          createdBy: entity.createdBy.attributes.value,
          updatedBy: entity.updatedBy.attributes.value,
          isDeleted: entity.isDeleted,
        })
        .returning([
          'id',
          'tenantId',
          'type',
          'isActive',
          'credentials',
          'destinationService',
          'profileName',
          'dataSourceType',
          'dbConfig',
          'webServiceConfig',
          'esriConfig',
          'fileLocationConfig',
          'scheduleType',
          'scheduleConfig',
          'temporalWorkflowId',
          'temporalScheduleId',
          'workflowStatus',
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

  async findById(id: UUID, tenantId: UUID): Promise<IntegrationProfile | null> {
    const result = await this.db
      .selectFrom('etl.integration_profiles')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  async findMany(
    criteria: IntegrationProfileSearchCriteria,
    tenantId: UUID,
  ): Promise<PaginatedResult<IntegrationProfile>> {
    const { page = 1, limit = 10, type, isActive } = criteria;
    const offset = (page - 1) * limit;

    let query = this.db
      .selectFrom('etl.integration_profiles')
      .selectAll()
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false);

    if (type) {
      query = query.where('type', '=', type as IntegrationProfile['attributes']['type']);
    }

    if (isActive !== undefined) {
      query = query.where('isActive', '=', isActive);
    }

    const [results, countResult] = await Promise.all([
      query.orderBy('createdAt', 'desc').limit(limit).offset(offset).execute(),
      this.db
        .selectFrom('etl.integration_profiles')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('tenantId', '=', tenantId.attributes.value)
        .where('isDeleted', '=', false)
        .executeTakeFirstOrThrow(),
    ]);

    return {
      data: results.map((row) => this.mapToEntity(row)),
      total: Number(countResult.count),
      page,
      limit,
    };
  }

  async delete(id: UUID, tenantId: UUID, userId: UUID): Promise<void> {
    await this.db
      .updateTable('etl.integration_profiles')
      .set({
        isDeleted: true,
        updatedAt: new Date(),
        updatedBy: userId.attributes.value,
      })
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .execute();
  }

  private mapToEntity(row: IntegrationProfileRow): IntegrationProfile {
    return IntegrationProfile.create(
      {
        tenantId: new UUID(row.tenantId),
        type: row.type as IntegrationProfileType,
        isActive: row.isActive,
        credentials: (row.credentials as Record<string, unknown>) ?? {},
        destinationService: row.destinationService ? (row.destinationService as DestinationService) : null,
        profileName: row.profileName ?? null,
        dataSourceType: row.dataSourceType as DataSourceType | null ?? null,
        dbConfig: row.dbConfig as DatabaseConfig | null ?? null,
        webServiceConfig: row.webServiceConfig as WebServiceConfig | null ?? null,
        esriConfig: row.esriConfig as ESRIServiceConfig | null ?? null,
        fileLocationConfig: row.fileLocationConfig as FileLocationConfig | null ?? null,
        scheduleType: row.scheduleType as ScheduleType | null ?? null,
        scheduleConfig: row.scheduleConfig as ScheduleConfig | null ?? null,
        temporalWorkflowId: row.temporalWorkflowId ?? null,
        temporalScheduleId: row.temporalScheduleId ?? null,
        workflowStatus: row.workflowStatus as 'active' | 'paused' | 'failed' | null ?? null,
        lastRunAt: row.lastRunAt ?? null,
        nextRunAt: row.nextRunAt ?? null,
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
