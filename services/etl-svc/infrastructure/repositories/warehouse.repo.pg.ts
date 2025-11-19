import type { Kysely } from 'kysely';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';
import type { ETLDatabase } from '../database/database';
import type {
  IWarehouseRepository,
  EntitySearchCriteria,
  EntityListResult,
} from '@src/domain/repositories/warehouse.repo.interface';
import { WarehouseEntity, type WarehouseEntityType } from '@src/domain/entities/warehouse-entity.entity';

interface WarehouseEntityRow {
  id: string;
  tenantId: string;
  integrationId: string;
  entityType: WarehouseEntityType;
  externalId: string;
  externalSource: string;
  entityData: unknown;
  syncMetadata: unknown;
  syncedToTargetSvc: boolean;
  syncedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  isDeleted: boolean;
}

export class PgWarehouseRepository implements IWarehouseRepository {
  constructor(private readonly db: Kysely<ETLDatabase>) {}

  async save(entity: WarehouseEntity): Promise<WarehouseEntity> {
    // Check if entity exists
    const existing = await this.db
      .selectFrom('warehouse.entities')
      .select(['id', 'tenantId'])
      .where('id', '=', entity.id.attributes.value)
      .executeTakeFirst();

    if (existing) {
      // Verify tenant matches
      if (existing.tenantId !== entity.attributes.tenantId.attributes.value) {
        throw new BadValueError('Tenant mismatch: cannot save entity for a different tenant');
      }

      // Update existing
      const result = await this.db
        .updateTable('warehouse.entities')
        .set({
          integrationId: entity.attributes.integrationId.attributes.value,
          entityType: entity.attributes.entityType,
          externalId: entity.attributes.externalId,
          externalSource: entity.attributes.externalSource,
          entityData: JSON.stringify(entity.attributes.entityData),
          syncMetadata: JSON.stringify(entity.attributes.syncMetadata),
          syncedToTargetSvc: entity.attributes.syncedToTargetSvc,
          syncedAt: entity.attributes.syncedAt,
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
      // Insert new
      const result = await this.db
        .insertInto('warehouse.entities')
        .values({
          id: entity.id.attributes.value,
          tenantId: entity.attributes.tenantId.attributes.value,
          integrationId: entity.attributes.integrationId.attributes.value,
          entityType: entity.attributes.entityType,
          externalId: entity.attributes.externalId,
          externalSource: entity.attributes.externalSource,
          entityData: JSON.stringify(entity.attributes.entityData),
          syncMetadata: JSON.stringify(entity.attributes.syncMetadata),
          syncedToTargetSvc: entity.attributes.syncedToTargetSvc,
          syncedAt: entity.attributes.syncedAt,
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

  async bulkSave(entities: WarehouseEntity[]): Promise<WarehouseEntity[]> {
    if (entities.length === 0) {
      return [];
    }

    // Use bulk insert with ON CONFLICT for efficient upsert
    const values = entities.map(entity => ({
      id: entity.id.attributes.value,
      tenantId: entity.attributes.tenantId.attributes.value,
      integrationId: entity.attributes.integrationId.attributes.value,
      entityType: entity.attributes.entityType,
      externalId: entity.attributes.externalId,
      externalSource: entity.attributes.externalSource,
      entityData: JSON.stringify(entity.attributes.entityData),
      syncMetadata: JSON.stringify(entity.attributes.syncMetadata),
      syncedToTargetSvc: entity.attributes.syncedToTargetSvc,
      syncedAt: entity.attributes.syncedAt,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
      createdBy: entity.createdBy.attributes.value,
      updatedBy: entity.updatedBy.attributes.value,
      isDeleted: entity.isDeleted,
    }));

    const results = await this.db
      .insertInto('warehouse.entities')
      .values(values)
      .onConflict(oc =>
        oc.columns(['tenantId', 'integrationId', 'entityType', 'externalSource', 'externalId']).doUpdateSet(eb => ({
          entityData: eb.ref('excluded.entityData'),
          syncMetadata: eb.ref('excluded.syncMetadata'),
          syncedToTargetSvc: eb.ref('excluded.syncedToTargetSvc'),
          syncedAt: eb.ref('excluded.syncedAt'),
          updatedAt: eb.ref('excluded.updatedAt'),
          updatedBy: eb.ref('excluded.updatedBy'),
          isDeleted: eb.ref('excluded.isDeleted'),
        })),
      )
      .returningAll()
      .execute();

    return results.map(row => this.mapToEntity(row));
  }

  async findById(id: UUID, tenantId: UUID): Promise<WarehouseEntity | null> {
    const result = await this.db
      .selectFrom('warehouse.entities')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  async findByExternalId(
    externalId: string,
    externalSource: string,
    entityType: WarehouseEntityType,
    integrationId: UUID,
    tenantId: UUID,
  ): Promise<WarehouseEntity | null> {
    const result = await this.db
      .selectFrom('warehouse.entities')
      .selectAll()
      .where('externalId', '=', externalId)
      .where('externalSource', '=', externalSource)
      .where('entityType', '=', entityType)
      .where('integrationId', '=', integrationId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  async findMany(criteria: EntitySearchCriteria, tenantId: UUID): Promise<EntityListResult> {
    const { limit = 100, offset = 0, entityType, integrationId, externalSource, synced, since } = criteria;

    let query = this.db
      .selectFrom('warehouse.entities')
      .selectAll()
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false);

    if (entityType !== undefined) {
      query = query.where('entityType', '=', entityType);
    }

    if (integrationId !== undefined) {
      query = query.where('integrationId', '=', integrationId.attributes.value);
    }

    if (externalSource !== undefined) {
      query = query.where('externalSource', '=', externalSource);
    }

    if (synced !== undefined) {
      query = query.where('syncedToTargetSvc', '=', synced);
    }

    if (since !== undefined) {
      query = query.where('createdAt', '>=', since);
    }

    const [results, countResult] = await Promise.all([
      query.orderBy('createdAt', 'desc').limit(limit).offset(offset).execute(),
      this.db
        .selectFrom('warehouse.entities')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('tenantId', '=', tenantId.attributes.value)
        .where('isDeleted', '=', false)
        .$if(entityType !== undefined, (qb) => qb.where('entityType', '=', entityType!))
        .$if(integrationId !== undefined, (qb) => qb.where('integrationId', '=', integrationId!.attributes.value))
        .$if(externalSource !== undefined, (qb) => qb.where('externalSource', '=', externalSource!))
        .$if(synced !== undefined, (qb) => qb.where('syncedToTargetSvc', '=', synced!))
        .$if(since !== undefined, (qb) => qb.where('createdAt', '>=', since!))
        .executeTakeFirstOrThrow(),
    ]);

    return {
      entities: results.map((row) => this.mapToEntity(row)),
      total: countResult.count,
      limit,
      offset,
    };
  }

  async markAsSynced(entityIds: UUID[], tenantId: UUID, principal: UUID): Promise<number> {
    const result = await this.db
      .updateTable('warehouse.entities')
      .set({
        syncedToTargetSvc: true,
        syncedAt: new Date(),
        updatedAt: new Date(),
        updatedBy: principal.attributes.value,
      })
      .where('tenantId', '=', tenantId.attributes.value)
      .where(
        'id',
        'in',
        entityIds.map((id) => id.attributes.value),
      )
      .execute();

    return Number(result[0]?.numUpdatedRows ?? 0);
  }

  async countUnsynced(tenantId: UUID, entityType?: WarehouseEntityType): Promise<number> {
    let query = this.db
      .selectFrom('warehouse.entities')
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .where('tenantId', '=', tenantId.attributes.value)
      .where('syncedToTargetSvc', '=', false)
      .where('isDeleted', '=', false);

    if (entityType !== undefined) {
      query = query.where('entityType', '=', entityType);
    }

    const result = await query.executeTakeFirstOrThrow();

    return result.count;
  }

  private mapToEntity(row: WarehouseEntityRow): WarehouseEntity {
    // Parse JSON fields
    let entityData: Record<string, unknown> = {};
    if (typeof row.entityData === 'string') {
      try {
        entityData = JSON.parse(row.entityData) as Record<string, unknown>;
      } catch {
        entityData = {};
      }
    } else if (typeof row.entityData === 'object' && row.entityData !== null) {
      entityData = row.entityData as Record<string, unknown>;
    }

    let syncMetadata: Record<string, unknown> = {};
    if (typeof row.syncMetadata === 'string') {
      try {
        syncMetadata = JSON.parse(row.syncMetadata) as Record<string, unknown>;
      } catch {
        syncMetadata = {};
      }
    } else if (typeof row.syncMetadata === 'object' && row.syncMetadata !== null) {
      syncMetadata = row.syncMetadata as Record<string, unknown>;
    }

    return WarehouseEntity.create(
      {
        tenantId: new UUID(row.tenantId),
        integrationId: new UUID(row.integrationId),
        entityType: row.entityType,
        externalId: row.externalId,
        externalSource: row.externalSource,
        entityData,
        syncMetadata,
        syncedToTargetSvc: row.syncedToTargetSvc,
        syncedAt: row.syncedAt,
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
