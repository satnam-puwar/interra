import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';
import {
  IntegrationProfile,
  IntegrationProfileType,
  ConfigurableDestination,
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
          connectionSettings: entity.attributes.connectionSettings
            ? JSON.stringify(entity.attributes.connectionSettings)
            : null,
          destination: entity.attributes.destination ?? null,
          triggerIntervalSeconds: entity.attributes.triggerIntervalSeconds ?? null,
          triggerCronSchedule: entity.attributes.triggerCronSchedule ?? null,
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
          'connectionSettings',
          'destination',
          'triggerIntervalSeconds',
          'triggerCronSchedule',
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
          connectionSettings: entity.attributes.connectionSettings
            ? JSON.stringify(entity.attributes.connectionSettings)
            : null,
          destination: entity.attributes.destination ?? null,
          triggerIntervalSeconds: entity.attributes.triggerIntervalSeconds ?? null,
          triggerCronSchedule: entity.attributes.triggerCronSchedule ?? null,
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
          'connectionSettings',
          'destination',
          'triggerIntervalSeconds',
          'triggerCronSchedule',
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
        connectionSettings: row.connectionSettings
          ? (row.connectionSettings as Record<string, unknown>)
          : null,
        destination: row.destination ? (row.destination as ConfigurableDestination) : null,
        triggerIntervalSeconds: row.triggerIntervalSeconds,
        triggerCronSchedule: row.triggerCronSchedule,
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
