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
  type ESRIConfig,
  type FileLocationConfig,
  type ScheduleConfig,
} from '@domain/entities/integration-profile.entity';
import type {
  IIntegrationProfileRepository,
  PaginatedResult,
  IntegrationProfileSearchCriteria,
} from '@domain/repositories/integration-profile.repo.interface';
import type { ETLDatabase, IntegrationProfileRow } from '../database/database';
import {
  encryptConfigCredentialsSync,
  decryptConfigCredentialsSync,
  encryptDatabaseConfigSync,
  decryptDatabaseConfigSync,
} from '../utils/encryption';

export class PgIntegrationProfileRepository implements IIntegrationProfileRepository {
  constructor(
    private readonly db: Kysely<ETLDatabase>,
    private readonly encryptionKey: string,
  ) {}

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
          destinationService: entity.attributes.destinationService ?? null,
          profileName: entity.attributes.profileName ?? null,
          dataSourceType: entity.attributes.dataSourceType ?? null,
          dbConfig: entity.attributes.dbConfig 
            ? JSON.stringify(encryptDatabaseConfigSync(entity.attributes.dbConfig, this.encryptionKey))
            : null,
          webServiceConfig: entity.attributes.webServiceConfig 
            ? JSON.stringify(encryptConfigCredentialsSync(entity.attributes.webServiceConfig, this.encryptionKey))
            : null,
          esriConfig: entity.attributes.esriConfig 
            ? JSON.stringify(encryptConfigCredentialsSync(entity.attributes.esriConfig, this.encryptionKey))
            : null,
          fileLocationConfig: entity.attributes.fileLocationConfig 
            ? JSON.stringify(encryptConfigCredentialsSync(entity.attributes.fileLocationConfig, this.encryptionKey))
            : null,
          scheduleType: entity.attributes.scheduleType ?? null,
          scheduleConfig: entity.attributes.scheduleConfig ? JSON.stringify(entity.attributes.scheduleConfig) : null,
          temporalWorkflowId: entity.attributes.temporalWorkflowId ?? null,
          temporalScheduleId: entity.attributes.temporalScheduleId ?? null,
          updatedAt: entity.updatedAt,
          updatedBy: entity.updatedBy.attributes.value,
          isDeleted: entity.isDeleted,
        })
        .where('id', '=', entity.id.attributes.value)
        .where('tenantId', '=', entity.attributes.tenantId.attributes.value)
        .returningAll()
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
          destinationService: entity.attributes.destinationService ?? null,
          profileName: entity.attributes.profileName ?? null,
          dataSourceType: entity.attributes.dataSourceType ?? null,
          dbConfig: entity.attributes.dbConfig 
            ? JSON.stringify(encryptDatabaseConfigSync(entity.attributes.dbConfig, this.encryptionKey))
            : null,
          webServiceConfig: entity.attributes.webServiceConfig 
            ? JSON.stringify(encryptConfigCredentialsSync(entity.attributes.webServiceConfig, this.encryptionKey))
            : null,
          esriConfig: entity.attributes.esriConfig 
            ? JSON.stringify(encryptConfigCredentialsSync(entity.attributes.esriConfig, this.encryptionKey))
            : null,
          fileLocationConfig: entity.attributes.fileLocationConfig 
            ? JSON.stringify(encryptConfigCredentialsSync(entity.attributes.fileLocationConfig, this.encryptionKey))
            : null,
          scheduleType: entity.attributes.scheduleType ?? null,
          scheduleConfig: entity.attributes.scheduleConfig ? JSON.stringify(entity.attributes.scheduleConfig) : null,
          temporalWorkflowId: entity.attributes.temporalWorkflowId ?? null,
          temporalScheduleId: entity.attributes.temporalScheduleId ?? null,
          createdAt: entity.createdAt,
          updatedAt: entity.updatedAt,
          createdBy: entity.createdBy.attributes.value,
          updatedBy: entity.updatedBy.attributes.value,
          isDeleted: entity.isDeleted,
        })
        .returningAll()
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
        destinationService: row.destinationService ? (row.destinationService as DestinationService) : null,
        profileName: row.profileName ?? null,
        dataSourceType: row.dataSourceType as DataSourceType | null ?? null,
        dbConfig: row.dbConfig 
          ? decryptDatabaseConfigSync(row.dbConfig as DatabaseConfig, this.encryptionKey)
          : null,
        webServiceConfig: row.webServiceConfig
          ? decryptConfigCredentialsSync(row.webServiceConfig as WebServiceConfig, this.encryptionKey)
          : null,
        esriConfig: row.esriConfig 
          ? decryptConfigCredentialsSync(row.esriConfig as ESRIConfig, this.encryptionKey)
          : null,
        fileLocationConfig: row.fileLocationConfig 
          ? decryptConfigCredentialsSync(row.fileLocationConfig as FileLocationConfig, this.encryptionKey)
          : null,
        scheduleType: row.scheduleType as ScheduleType | null ?? null,
        scheduleConfig: row.scheduleConfig as ScheduleConfig | null ?? null,
        temporalWorkflowId: row.temporalWorkflowId ?? null,
        temporalScheduleId: row.temporalScheduleId ?? null,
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
