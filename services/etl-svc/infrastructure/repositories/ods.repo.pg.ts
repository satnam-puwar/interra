import type { Kysely } from 'kysely';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { ETLDatabase } from '../database/database';
import type {
  IODSRepository,
  EntitySearchCriteria,
  EntityListResult,
} from '@src/domain/repositories/ods.repo.interface';
import { ODSEntity } from '@src/domain/entities/ods-entity.entity';
import type { RawEntity, TransformedEntity } from '@domain/schemas/configuration.schemas';

interface ODSEntityRow {
  id: string;
  integrationId: string;
  externalId: string;
  rawEntity: unknown;
  transformedEntity: unknown;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  isDeleted: boolean;
}

export class PgODSRepository implements IODSRepository {
  constructor(private readonly db: Kysely<ETLDatabase>) {}

  async save(entity: ODSEntity): Promise<ODSEntity> {
    // Check if entity exists
    const existing = await this.db
      .selectFrom('ods.entities')
      .select(['id'])
      .where('id', '=', entity.id.attributes.value)
      .executeTakeFirst();

    if (existing) {
      // Update existing
      const result = await this.db
        .updateTable('ods.entities')
        .set({
          integrationId: entity.attributes.integrationId.attributes.value,
          externalId: entity.attributes.externalId,
          rawEntity: entity.attributes.rawEntity,
          transformedEntity: entity.attributes.transformedEntity,
          updatedAt: entity.updatedAt,
          updatedBy: entity.updatedBy.attributes.value,
          isDeleted: entity.isDeleted,
        })
        .where('id', '=', entity.id.attributes.value)
        .returningAll()
        .executeTakeFirstOrThrow();

      return this.mapToEntity(result);
    } else {
      // Insert new
      const result = await this.db
        .insertInto('ods.entities')
        .values({
          id: entity.id.attributes.value,
          integrationId: entity.attributes.integrationId.attributes.value,
          externalId: entity.attributes.externalId,
          rawEntity: entity.attributes.rawEntity,
          transformedEntity: entity.attributes.transformedEntity,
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

  async bulkSave(entities: ODSEntity[]): Promise<ODSEntity[]> {
    if (entities.length === 0) {
      return [];
    }

    // Use bulk insert with ON CONFLICT for efficient upsert
    const values = entities.map(entity => ({
      id: entity.id.attributes.value,
      integrationId: entity.attributes.integrationId.attributes.value,
      externalId: entity.attributes.externalId,
      rawEntity: entity.attributes.rawEntity,
      transformedEntity: entity.attributes.transformedEntity,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
      createdBy: entity.createdBy.attributes.value,
      updatedBy: entity.updatedBy.attributes.value,
      isDeleted: entity.isDeleted,
    }));

    const results = await this.db
      .insertInto('ods.entities')
      .values(values)
      .onConflict(oc =>
        oc.columns(['integrationId', 'externalId']).doUpdateSet(eb => ({
          rawEntity: eb.ref('excluded.rawEntity'),
          transformedEntity: eb.ref('excluded.transformedEntity'),
          updatedAt: eb.ref('excluded.updatedAt'),
          updatedBy: eb.ref('excluded.updatedBy'),
          isDeleted: eb.ref('excluded.isDeleted'),
        })),
      )
      .returningAll()
      .execute();

    return results.map(row => this.mapToEntity(row));
  }

  async findById(id: UUID): Promise<ODSEntity | null> {
    const result = await this.db
      .selectFrom('ods.entities')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  async findByExternalId(externalId: string, integrationId: UUID): Promise<ODSEntity | null> {
    const result = await this.db
      .selectFrom('ods.entities')
      .selectAll()
      .where('externalId', '=', externalId)
      .where('integrationId', '=', integrationId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  async findMany(criteria: EntitySearchCriteria): Promise<EntityListResult> {
    const { limit = 100, offset = 0, integrationId, since } = criteria;

    let query = this.db.selectFrom('ods.entities').selectAll().where('isDeleted', '=', false);

    if (integrationId !== undefined) {
      query = query.where('integrationId', '=', integrationId.attributes.value);
    }

    if (since !== undefined) {
      query = query.where('createdAt', '>=', since);
    }

    const [results, countResult] = await Promise.all([
      query.orderBy('createdAt', 'desc').limit(limit).offset(offset).execute(),
      this.db
        .selectFrom('ods.entities')
        .select(eb => eb.fn.countAll<number>().as('count'))
        .where('isDeleted', '=', false)
        .$if(integrationId !== undefined, qb => qb.where('integrationId', '=', integrationId!.attributes.value))
        .$if(since !== undefined, qb => qb.where('createdAt', '>=', since!))
        .executeTakeFirstOrThrow(),
    ]);

    return {
      entities: results.map(row => this.mapToEntity(row)),
      total: countResult.count,
      limit,
      offset,
    };
  }

  // eslint-disable-next-line @typescript-eslint/class-methods-use-this
  private mapToEntity(row: ODSEntityRow): ODSEntity {
    // Parse JSON fields
    let rawEntity: RawEntity = {};
    if (typeof row.rawEntity === 'string') {
      try {
        rawEntity = JSON.parse(row.rawEntity) as RawEntity;
      } catch {
        rawEntity = {};
      }
    } else if (typeof row.rawEntity === 'object' && row.rawEntity !== null) {
      rawEntity = row.rawEntity as RawEntity;
    }

    let transformedEntity: TransformedEntity = {};
    if (typeof row.transformedEntity === 'string') {
      try {
        transformedEntity = JSON.parse(row.transformedEntity) as TransformedEntity;
      } catch {
        transformedEntity = {};
      }
    } else if (typeof row.transformedEntity === 'object' && row.transformedEntity !== null) {
      transformedEntity = row.transformedEntity as TransformedEntity;
    }

    return ODSEntity.create(
      {
        integrationId: new UUID(row.integrationId),
        externalId: row.externalId,
        rawEntity,
        transformedEntity,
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
