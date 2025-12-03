import { BadValueError, ConfigurationError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import * as Iron from '@hapi/iron';
import type { Kysely } from 'kysely';
import type {
  IntegrationProfileType,
  TargetEntityType,
  DataSourceType,
  ScheduleType,
  DataSourceUnion,
  ScheduleUnion,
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

/** Check if a value is an Iron-sealed token */
const isSealed = (value: string): boolean => value.startsWith('Fe26.');

export class PgIntegrationProfileRepository implements IIntegrationProfileRepository {
  constructor(
    private readonly db: Kysely<ETLDatabase>,
    private readonly encryptionKey: string,
  ) {
    // Fail-fast validation: reject empty or weak encryption keys
    if (!encryptionKey || encryptionKey.trim() === '') {
      throw new ConfigurationError(
        'Encryption key cannot be empty. Service cannot start with invalid encryption configuration.',
      );
    }
    if (encryptionKey.length < 32) {
      throw new ConfigurationError(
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
    }

    // Extract and encrypt the appropriate config based on dataSourceType
    const { dataSourceType, dataSourceConfig } = entity.attributes;
    let dbConfig: DatabaseConfig | null = null;
    let webServiceConfig: WebServiceConfig | null = null;
    let esriConfig: ESRIConfig | null = null;
    let fileLocationConfig: FileLocationConfig | null = null;

    if (dataSourceType !== undefined && dataSourceConfig !== undefined) {
      switch (dataSourceType) {
        case 'database': {
          // Encrypt password field directly
          const config = dataSourceConfig as DatabaseConfig;
          const encryptedPassword = await Iron.seal(config.password, this.encryptionKey, Iron.defaults);
          dbConfig = { ...config, password: encryptedPassword };
          break;
        }
        case 'web_service': {
          // Encrypt entire credentials object if present
          const config = dataSourceConfig as WebServiceConfig;
          if (config.credentials) {
            const encryptedCredentials = await Iron.seal(config.credentials, this.encryptionKey, Iron.defaults);
            webServiceConfig = { ...config, credentials: encryptedCredentials as unknown as typeof config.credentials };
          } else {
            webServiceConfig = config;
          }
          break;
        }
        case 'esri_service': {
          // Encrypt entire credentials object if present
          const config = dataSourceConfig as ESRIConfig;
          if (config.credentials) {
            const encryptedCredentials = await Iron.seal(config.credentials, this.encryptionKey, Iron.defaults);
            esriConfig = { ...config, credentials: encryptedCredentials as unknown as typeof config.credentials };
          } else {
            esriConfig = config;
          }
          break;
        }
        case 'file_location': {
          // Encrypt entire credentials object
          const config = dataSourceConfig as FileLocationConfig;
          const encryptedCredentials = await Iron.seal(config.credentials, this.encryptionKey, Iron.defaults);
          // Cast credentials to string as that's what we store (Iron token)
          fileLocationConfig = { ...config, credentials: encryptedCredentials } as unknown as FileLocationConfig;
          break;
        }
      }
    }

    const result = existing
      ? await this.db
          .updateTable('etl.integration_profiles')
          .set({
            type: entity.attributes.type,
            isActive: entity.attributes.isActive,
            targetEntityType: entity.attributes.targetEntityType ?? null,
            shouldBatchEntities: entity.attributes.shouldBatchEntities,
            profileName: entity.attributes.profileName ?? null,
            dataSourceType: dataSourceType ?? null,
            dbConfig: dbConfig ? JSON.stringify(dbConfig) : null,
            webServiceConfig: webServiceConfig ? JSON.stringify(webServiceConfig) : null,
            esriConfig: esriConfig ? JSON.stringify(esriConfig) : null,
            fileLocationConfig: fileLocationConfig ? JSON.stringify(fileLocationConfig) : null,
            scheduleType: entity.attributes.scheduleType ?? null,
            scheduleConfig: entity.attributes.scheduleConfig ? JSON.stringify(entity.attributes.scheduleConfig) : null,
            fieldMappings: entity.attributes.fieldMappings ? JSON.stringify(entity.attributes.fieldMappings) : null,
            workflowId: entity.attributes.workflowId ?? null,
            scheduleId: entity.attributes.scheduleId ?? null,
            updatedAt: entity.updatedAt,
            updatedBy: entity.updatedBy.attributes.value,
            isDeleted: entity.isDeleted,
          })
          .where('id', '=', entity.id.attributes.value)
          .where('tenantId', '=', entity.attributes.tenantId.attributes.value)
          .returningAll()
          .executeTakeFirstOrThrow()
      : await this.db
          .insertInto('etl.integration_profiles')
          .values({
            id: entity.id.attributes.value,
            tenantId: entity.attributes.tenantId.attributes.value,
            type: entity.attributes.type,
            isActive: entity.attributes.isActive,
            targetEntityType: entity.attributes.targetEntityType ?? null,
            shouldBatchEntities: entity.attributes.shouldBatchEntities,
            profileName: entity.attributes.profileName ?? null,
            dataSourceType: dataSourceType ?? null,
            dbConfig: dbConfig ? JSON.stringify(dbConfig) : null,
            webServiceConfig: webServiceConfig ? JSON.stringify(webServiceConfig) : null,
            esriConfig: esriConfig ? JSON.stringify(esriConfig) : null,
            fileLocationConfig: fileLocationConfig ? JSON.stringify(fileLocationConfig) : null,
            scheduleType: entity.attributes.scheduleType ?? null,
            scheduleConfig: entity.attributes.scheduleConfig ? JSON.stringify(entity.attributes.scheduleConfig) : null,
            fieldMappings: entity.attributes.fieldMappings ? JSON.stringify(entity.attributes.fieldMappings) : null,
            workflowId: entity.attributes.workflowId ?? null,
            scheduleId: entity.attributes.scheduleId ?? null,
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

  async findMany(criteria: IntegrationProfileSearchCriteria): Promise<PaginatedResult<IntegrationProfile>> {
    const { page = 1, limit = 10, type, isActive, tenantIds } = criteria;
    const offset = (page - 1) * limit;

    let query = this.db.selectFrom('etl.integration_profiles').where('isDeleted', '=', false);

    if (tenantIds !== undefined && tenantIds.length > 0) {
      const tenantIdValues = tenantIds.map(id => id.attributes.value);
      query = query.where('tenantId', 'in', tenantIdValues);
    }

    if (type !== undefined) {
      query = query.where('type', '=', type as IntegrationProfile['attributes']['type']);
    }

    if (isActive !== undefined) {
      query = query.where('isActive', '=', isActive);
    }

    const [results, countResult] = await Promise.all([
      query.selectAll().orderBy('createdAt', 'desc').limit(limit).offset(offset).execute(),
      query.select(eb => eb.fn.countAll<number>().as('count')).executeTakeFirstOrThrow(),
    ]);

    return {
      data: await Promise.all(results.map(async row => this.mapToEntity(row))),
      total: Number(countResult.count),
      page,
      limit,
    };
  }

  private async mapToEntity(row: IntegrationProfileRow): Promise<IntegrationProfile> {
    // Build the data source union based on dataSourceType
    let dataSourceUnion: DataSourceUnion;
    const dataSourceType = row.dataSourceType as DataSourceType | null;

    if (dataSourceType === null || dataSourceType === undefined) {
      dataSourceUnion = {};
    } else {
      switch (dataSourceType) {
        case 'database': {
          if (row.dbConfig) {
            const config = row.dbConfig as DatabaseConfig;
            // Decrypt password if it's sealed
            const password =
              typeof config.password === 'string' && isSealed(config.password)
                ? ((await Iron.unseal(config.password, this.encryptionKey, Iron.defaults)) as string)
                : config.password;
            dataSourceUnion = { dataSourceType: 'database', dataSourceConfig: { ...config, password } };
          } else {
            dataSourceUnion = {};
          }
          break;
        }
        case 'web_service': {
          if (row.webServiceConfig) {
            const config = row.webServiceConfig as WebServiceConfig;
            // Decrypt credentials if sealed
            const credentials =
              typeof config.credentials === 'string' && isSealed(config.credentials)
                ? ((await Iron.unseal(
                    config.credentials,
                    this.encryptionKey,
                    Iron.defaults,
                  )) as WebServiceConfig['credentials'])
                : config.credentials;
            const dataSourceConfig = credentials !== undefined ? { ...config, credentials } : config;
            dataSourceUnion = { dataSourceType: 'web_service', dataSourceConfig };
          } else {
            dataSourceUnion = {};
          }
          break;
        }
        case 'esri_service': {
          if (row.esriConfig) {
            const config = row.esriConfig as ESRIConfig;
            // Decrypt credentials if sealed
            const credentials =
              typeof config.credentials === 'string' && isSealed(config.credentials)
                ? ((await Iron.unseal(
                    config.credentials,
                    this.encryptionKey,
                    Iron.defaults,
                  )) as ESRIConfig['credentials'])
                : config.credentials;
            const dataSourceConfig = credentials !== undefined ? { ...config, credentials } : config;
            dataSourceUnion = { dataSourceType: 'esri_service', dataSourceConfig };
          } else {
            dataSourceUnion = {};
          }
          break;
        }
        case 'file_location': {
          if (row.fileLocationConfig) {
            const config = row.fileLocationConfig as FileLocationConfig;
            // Decrypt credentials if sealed
            const credentials =
              typeof config.credentials === 'string' && isSealed(config.credentials)
                ? await Iron.unseal(config.credentials, this.encryptionKey, Iron.defaults)
                : config.credentials;
            // Cast to FileLocationConfig since we're restoring the original credentials type
            const dataSourceConfig = { ...config, credentials } as unknown as FileLocationConfig;
            dataSourceUnion = { dataSourceType: 'file_location', dataSourceConfig };
          } else {
            dataSourceUnion = {};
          }
          break;
        }
      }
    }

    // Build the schedule union based on scheduleType
    let scheduleUnion: ScheduleUnion;
    const scheduleType = row.scheduleType as ScheduleType | null;
    const scheduleConfig = row.scheduleConfig as ScheduleConfig | null;

    if (scheduleType === null || scheduleType === undefined || scheduleConfig === null) {
      scheduleUnion = {};
    } else {
      scheduleUnion = { scheduleType, scheduleConfig };
    }

    return IntegrationProfile.create(
      {
        tenantId: new UUID(row.tenantId),
        type: row.type as IntegrationProfileType,
        isActive: row.isActive,
        targetEntityType: (row.targetEntityType as TargetEntityType | null) ?? undefined,
        shouldBatchEntities: row.shouldBatchEntities,
        profileName: row.profileName ?? undefined,
        ...dataSourceUnion,
        ...scheduleUnion,
        fieldMappings: (row.fieldMappings as FieldMappingsConfig | null) ?? undefined,
        workflowId: row.workflowId ?? undefined,
        scheduleId: row.scheduleId ?? undefined,
      },
      {
        id: new UUID(row.id),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        createdBy: new UUID(row.createdBy),
        updatedBy: new UUID(row.updatedBy),
        isDeleted: row.isDeleted,
      },
    );
  }
}
