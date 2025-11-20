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
  encryptConfigCredentialsAsync,
  decryptConfigCredentialsAsync,
  encryptDatabaseConfigAsync,
  decryptDatabaseConfigAsync,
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

      // Encrypt configs before saving
      const [dbConfig, webServiceConfig, esriConfig, fileLocationConfig] = await Promise.all([
        entity.attributes.dbConfig
          ? encryptDatabaseConfigAsync(entity.attributes.dbConfig, this.encryptionKey)
          : Promise.resolve(null),
        entity.attributes.webServiceConfig
          ? encryptConfigCredentialsAsync(entity.attributes.webServiceConfig, this.encryptionKey)
          : Promise.resolve(null),
        entity.attributes.esriConfig
          ? encryptConfigCredentialsAsync(entity.attributes.esriConfig, this.encryptionKey)
          : Promise.resolve(null),
        entity.attributes.fileLocationConfig
          ? encryptConfigCredentialsAsync(entity.attributes.fileLocationConfig, this.encryptionKey)
          : Promise.resolve(null),
      ]);

      const result = await this.db
        .updateTable('etl.integration_profiles')
        .set({
          type: entity.attributes.type,
          isActive: entity.attributes.isActive,
          destinationService: entity.attributes.destinationService ?? null,
          profileName: entity.attributes.profileName ?? null,
          dataSourceType: entity.attributes.dataSourceType ?? null,
          dbConfig: dbConfig ? JSON.stringify(dbConfig) : null,
          webServiceConfig: webServiceConfig ? JSON.stringify(webServiceConfig) : null,
          esriConfig: esriConfig ? JSON.stringify(esriConfig) : null,
          fileLocationConfig: fileLocationConfig ? JSON.stringify(fileLocationConfig) : null,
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

      return await this.mapToEntity(result);
    } else {
      // Encrypt configs before saving
      const [dbConfig, webServiceConfig, esriConfig, fileLocationConfig] = await Promise.all([
        entity.attributes.dbConfig
          ? encryptDatabaseConfigAsync(entity.attributes.dbConfig, this.encryptionKey)
          : Promise.resolve(null),
        entity.attributes.webServiceConfig
          ? encryptConfigCredentialsAsync(entity.attributes.webServiceConfig, this.encryptionKey)
          : Promise.resolve(null),
        entity.attributes.esriConfig
          ? encryptConfigCredentialsAsync(entity.attributes.esriConfig, this.encryptionKey)
          : Promise.resolve(null),
        entity.attributes.fileLocationConfig
          ? encryptConfigCredentialsAsync(entity.attributes.fileLocationConfig, this.encryptionKey)
          : Promise.resolve(null),
      ]);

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
          dbConfig: dbConfig ? JSON.stringify(dbConfig) : null,
          webServiceConfig: webServiceConfig ? JSON.stringify(webServiceConfig) : null,
          esriConfig: esriConfig ? JSON.stringify(esriConfig) : null,
          fileLocationConfig: fileLocationConfig ? JSON.stringify(fileLocationConfig) : null,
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

      return await this.mapToEntity(result);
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

    return result ? await this.mapToEntity(result) : null;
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
      data: await Promise.all(results.map((row) => this.mapToEntity(row))),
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

  private async mapToEntity(row: IntegrationProfileRow): Promise<IntegrationProfile> {
    const [dbConfig, webServiceConfig, esriConfig, fileLocationConfig] = await Promise.all([
      row.dbConfig
        ? decryptDatabaseConfigAsync(row.dbConfig as DatabaseConfig, this.encryptionKey)
        : Promise.resolve(null),
      row.webServiceConfig
        ? decryptConfigCredentialsAsync(row.webServiceConfig as WebServiceConfig, this.encryptionKey)
        : Promise.resolve(null),
      row.esriConfig
        ? decryptConfigCredentialsAsync(row.esriConfig as ESRIConfig, this.encryptionKey)
        : Promise.resolve(null),
      row.fileLocationConfig
        ? decryptConfigCredentialsAsync(row.fileLocationConfig as FileLocationConfig, this.encryptionKey)
        : Promise.resolve(null),
    ]);

    return IntegrationProfile.create(
      {
        tenantId: new UUID(row.tenantId),
        type: row.type as IntegrationProfileType,
        isActive: row.isActive,
        destinationService: row.destinationService ? (row.destinationService as DestinationService) : null,
        profileName: row.profileName ?? null,
        dataSourceType: row.dataSourceType as DataSourceType | null ?? null,
        dbConfig,
        webServiceConfig,
        esriConfig,
        fileLocationConfig,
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
