import { UUID } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';
import type { Transformation } from '@domain/entities/transformation.entity';
import { TransformationEntity } from '@domain/entities/transformation.entity';
import type { ITransformationRepository } from '@domain/repositories/transformation.repo.interface';
import type { ETLDatabase, TransformationRow } from '../database/database';

export class PgTransformationRepository implements ITransformationRepository {
  constructor(private readonly db: Kysely<ETLDatabase>) {}

  async save(entity: TransformationEntity): Promise<TransformationEntity> {
    const existing = await this.db
      .selectFrom('etl.transformations')
      .select(['id'])
      .where('id', '=', entity.id.attributes.value)
      .executeTakeFirst();

    if (existing) {
      const result = await this.db
        .updateTable('etl.transformations')
        .set({
          order: entity.attributes.order,
          transformation: entity.attributes.transformation,
          transformationArgs: JSON.stringify(entity.attributes.transformationArgs),
          updatedAt: entity.updatedAt,
          updatedBy: entity.updatedBy.attributes.value,
          isDeleted: entity.isDeleted,
        })
        .where('id', '=', entity.id.attributes.value)
        .returning([
          'id',
          'fieldMappingId',
          'order',
          'transformation',
          'transformationArgs',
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
        .insertInto('etl.transformations')
        .values({
          id: entity.id.attributes.value,
          fieldMappingId: entity.attributes.fieldMappingId.attributes.value,
          order: entity.attributes.order,
          transformation: entity.attributes.transformation,
          transformationArgs: JSON.stringify(entity.attributes.transformationArgs),
          createdAt: entity.createdAt,
          updatedAt: entity.updatedAt,
          createdBy: entity.createdBy.attributes.value,
          updatedBy: entity.updatedBy.attributes.value,
          isDeleted: entity.isDeleted,
        })
        .returning([
          'id',
          'fieldMappingId',
          'order',
          'transformation',
          'transformationArgs',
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

  async findById(id: UUID): Promise<TransformationEntity | null> {
    const result = await this.db
      .selectFrom('etl.transformations')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  async findByFieldMappingId(fieldMappingId: UUID): Promise<TransformationEntity[]> {
    const results = await this.db
      .selectFrom('etl.transformations')
      .selectAll()
      .where('fieldMappingId', '=', fieldMappingId.attributes.value)
      .where('isDeleted', '=', false)
      .orderBy('order', 'asc')
      .execute();

    return results.map(row => this.mapToEntity(row));
  }

  async delete(id: UUID, userId: UUID): Promise<void> {
    await this.db
      .updateTable('etl.transformations')
      .set({
        isDeleted: true,
        updatedAt: new Date(),
        updatedBy: userId.attributes.value,
      })
      .where('id', '=', id.attributes.value)
      .execute();
  }

  async deleteByFieldMappingId(fieldMappingId: UUID, userId: UUID): Promise<void> {
    await this.db
      .updateTable('etl.transformations')
      .set({
        isDeleted: true,
        updatedAt: new Date(),
        updatedBy: userId.attributes.value,
      })
      .where('fieldMappingId', '=', fieldMappingId.attributes.value)
      .execute();
  }

  // eslint-disable-next-line @typescript-eslint/class-methods-use-this
  private mapToEntity(row: TransformationRow): TransformationEntity {
    return TransformationEntity.create(
      {
        fieldMappingId: new UUID(row.fieldMappingId),
        order: row.order,
        transformation: row.transformation as Transformation,
        transformationArgs: (row.transformationArgs as Record<string, unknown>) ?? {},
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
