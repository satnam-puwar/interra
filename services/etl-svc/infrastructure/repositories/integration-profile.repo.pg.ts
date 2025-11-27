import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';
import type {
  IntegrationProfileType,
  TargetEntityType,
  DataSourceType,
  ScheduleType,
} from '@domain/entities/integration-profile.entity';
import {
  IntegrationProfile,
  type DatabaseConfig,
  type WebServiceConfig,
  type ESRIConfig,
  type FileLocationConfig,
  type ScheduleConfig,
} from '@domain/entities/integration-profile.entity';
import type { FieldMappingsConfig } from '@domain/schemas/field-mapping.schemas';
import type {
  IIntegrationProfileRepository,
  PaginatedResult,
  IntegrationProfileSearchCriteria,
} from '@domain/repositories/integration-profile.repo.interface';
import type { ETLDatabase, IntegrationProfileRow } from '../database/database';
import {
  encryptConfigCredentials,
  decryptConfigCredentials,
  encryptDatabaseConfig,
  decryptDatabaseConfig,
} from '../utils/encryption';

export class PgIntegrationProfileRepository implements IIntegrationProfileRepository {
  constructor(
    private readonly db: Kysely<ETLDatabase>,
    private readonly encryptionKey: string,
  ) {
    // Fail-fast validation: reject empty or weak encryption keys
    if (!encryptionKey || encryptionKey.trim() === '') {
      throw new Error('Encryption key cannot be empty. Service cannot start with invalid encryption configuration.');
    }
    if (encryptionKey.length < 32) {
      throw new Error(
        `Encryption key must be at least 32 characters for adequate security (current length: ${encryptionKey.length}). ` +
          'Service cannot start with weak encryption key.',
      );
    }
  }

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
          ? encryptDatabaseConfig(entity.attributes.dbConfig, this.encryptionKey)
          : Promise.resolve(null),
        entity.attributes.webServiceConfig
          ? encryptConfigCredentials(entity.attributes.webServiceConfig, this.encryptionKey)
          : Promise.resolve(null),
        entity.attributes.esriConfig
          ? encryptConfigCredentials(entity.attributes.esriConfig, this.encryptionKey)
          : Promise.resolve(null),
        entity.attributes.fileLocationConfig
          ? encryptConfigCredentials(entity.attributes.fileLocationConfig, this.encryptionKey)
          : Promise.resolve(null),
      ]);

      const result = await this.db
        .updateTable('etl.integration_profiles')
        .set({
          type: entity.attributes.type,
          isActive: entity.attributes.isActive,
          targetEntityType: entity.attributes.targetEntityType ?? null,
          shouldBatchEntities: entity.attributes.shouldBatchEntities,
          profileName: entity.attributes.profileName ?? null,
          dataSourceType: entity.attributes.dataSourceType ?? null,
          dbConfig: dbConfig ? JSON.stringify(dbConfig) : null,
          webServiceConfig: webServiceConfig ? JSON.stringify(webServiceConfig) : null,
          esriConfig: esriConfig ? JSON.stringify(esriConfig) : null,
          fileLocationConfig: fileLocationConfig ? JSON.stringify(fileLocationConfig) : null,
          scheduleType: entity.attributes.scheduleType ?? null,
          scheduleConfig: entity.attributes.scheduleConfig ? JSON.stringify(entity.attributes.scheduleConfig) : null,
          fieldMappings: entity.attributes.fieldMappings ? JSON.stringify(entity.attributes.fieldMappings) : null,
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
          ? encryptDatabaseConfig(entity.attributes.dbConfig, this.encryptionKey)
          : Promise.resolve(null),
        entity.attributes.webServiceConfig
          ? encryptConfigCredentials(entity.attributes.webServiceConfig, this.encryptionKey)
          : Promise.resolve(null),
        entity.attributes.esriConfig
          ? encryptConfigCredentials(entity.attributes.esriConfig, this.encryptionKey)
          : Promise.resolve(null),
        entity.attributes.fileLocationConfig
          ? encryptConfigCredentials(entity.attributes.fileLocationConfig, this.encryptionKey)
          : Promise.resolve(null),
      ]);

      const result = await this.db
        .insertInto('etl.integration_profiles')
        .values({
          id: entity.id.attributes.value,
          tenantId: entity.attributes.tenantId.attributes.value,
          type: entity.attributes.type,
          isActive: entity.attributes.isActive,
          targetEntityType: entity.attributes.targetEntityType ?? null,
          shouldBatchEntities: entity.attributes.shouldBatchEntities,
          profileName: entity.attributes.profileName ?? null,
          dataSourceType: entity.attributes.dataSourceType ?? null,
          dbConfig: dbConfig ? JSON.stringify(dbConfig) : null,
          webServiceConfig: webServiceConfig ? JSON.stringify(webServiceConfig) : null,
          esriConfig: esriConfig ? JSON.stringify(esriConfig) : null,
          fileLocationConfig: fileLocationConfig ? JSON.stringify(fileLocationConfig) : null,
          scheduleType: entity.attributes.scheduleType ?? null,
          scheduleConfig: entity.attributes.scheduleConfig ? JSON.stringify(entity.attributes.scheduleConfig) : null,
          fieldMappings: entity.attributes.fieldMappings ? JSON.stringify(entity.attributes.fieldMappings) : null,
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

  async findById(id: UUID, tenantId?: UUID): Promise<IntegrationProfile | null> {
    let query = this.db
      .selectFrom('etl.integration_profiles')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false);

    if (tenantId) {
      query = query.where('tenantId', '=', tenantId.attributes.value);
    }

    const result = await query.executeTakeFirst();

    return result ? await this.mapToEntity(result) : null;
  }

  async findMany(criteria: IntegrationProfileSearchCriteria): Promise<PaginatedResult<IntegrationProfile>> {
    const { page = 1, limit = 10, type, isActive, tenantId } = criteria;
    const offset = (page - 1) * limit;

    let query = this.db.selectFrom('etl.integration_profiles').selectAll().where('isDeleted', '=', false);

    if (tenantId !== undefined) {
      query = query.where('tenantId', '=', tenantId.attributes.value);
    }

    if (type !== undefined && type.length > 0) {
      query = query.where('type', '=', type as IntegrationProfile['attributes']['type']);
    }

    if (isActive !== undefined) {
      query = query.where('isActive', '=', isActive);
    }

    const [results, countResult] = await Promise.all([
      query.orderBy('createdAt', 'desc').limit(limit).offset(offset).execute(),
      (async (): Promise<{ count: number }> => {
        let countQuery = this.db
          .selectFrom('etl.integration_profiles')
          .select(eb => eb.fn.countAll<number>().as('count'))
          .where('isDeleted', '=', false);

        if (tenantId !== undefined) {
          countQuery = countQuery.where('tenantId', '=', tenantId.attributes.value);
        }

        if (type !== undefined && type.length > 0) {
          countQuery = countQuery.where('type', '=', type as IntegrationProfile['attributes']['type']);
        }

        if (isActive !== undefined) {
          countQuery = countQuery.where('isActive', '=', isActive);
        }

        return countQuery.executeTakeFirstOrThrow();
      })(),
    ]);

    return {
      data: await Promise.all(results.map(async row => this.mapToEntity(row))),
      total: Number(countResult.count),
      page,
      limit,
    };
  }

  private async mapToEntity(row: IntegrationProfileRow): Promise<IntegrationProfile> {
    const [dbConfig, webServiceConfig, esriConfig, fileLocationConfig] = await Promise.all([
      row.dbConfig ? decryptDatabaseConfig(row.dbConfig as DatabaseConfig, this.encryptionKey) : Promise.resolve(null),
      row.webServiceConfig
        ? decryptConfigCredentials(row.webServiceConfig as WebServiceConfig, this.encryptionKey)
        : Promise.resolve(null),
      row.esriConfig
        ? decryptConfigCredentials(row.esriConfig as ESRIConfig, this.encryptionKey)
        : Promise.resolve(null),
      row.fileLocationConfig
        ? decryptConfigCredentials(row.fileLocationConfig as FileLocationConfig, this.encryptionKey)
        : Promise.resolve(null),
    ]);

    return IntegrationProfile.create(
      {
        tenantId: new UUID(row.tenantId),
        type: row.type as IntegrationProfileType,
        isActive: row.isActive,
        targetEntityType: row.targetEntityType ? (row.targetEntityType as TargetEntityType) : null,
        shouldBatchEntities: row.shouldBatchEntities,
        profileName: row.profileName ?? null,
        dataSourceType: (row.dataSourceType as DataSourceType | null) ?? null,
        dbConfig,
        webServiceConfig,
        esriConfig,
        fileLocationConfig,
        scheduleType: (row.scheduleType as ScheduleType | null) ?? null,
        scheduleConfig: (row.scheduleConfig as ScheduleConfig | null) ?? null,
        fieldMappings: (row.fieldMappings as FieldMappingsConfig | null) ?? null,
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
