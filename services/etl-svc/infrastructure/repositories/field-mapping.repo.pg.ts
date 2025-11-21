import { UUID } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';
import { FieldMapping } from '@domain/entities/field-mapping.entity';
import type { IFieldMappingRepository } from '@domain/repositories/field-mapping.repo.interface';
import type { ETLDatabase, FieldMappingRow } from '../database/database';

export class PgFieldMappingRepository implements IFieldMappingRepository {
  constructor(private readonly db: Kysely<ETLDatabase>) {}

  async save(entity: FieldMapping): Promise<FieldMapping> {
    const existing = await this.db
      .selectFrom('etl.field_mappings')
      .select(['id'])
      .where('id', '=', entity.id.attributes.value)
      .executeTakeFirst();

    if (existing) {
      const result = await this.db
        .updateTable('etl.field_mappings')
        .set({
          sourcePath: entity.attributes.sourcePath,
          destinationPath: entity.attributes.destinationPath,
          updatedAt: entity.updatedAt,
          updatedBy: entity.updatedBy.attributes.value,
          isDeleted: entity.isDeleted,
        })
        .where('id', '=', entity.id.attributes.value)
        .returning([
          'id',
          'integrationProfileId',
          'sourcePath',
          'destinationPath',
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
        .insertInto('etl.field_mappings')
        .values({
          id: entity.id.attributes.value,
          integrationProfileId: entity.attributes.integrationProfileId.attributes.value,
          sourcePath: entity.attributes.sourcePath,
          destinationPath: entity.attributes.destinationPath,
          createdAt: entity.createdAt,
          updatedAt: entity.updatedAt,
          createdBy: entity.createdBy.attributes.value,
          updatedBy: entity.updatedBy.attributes.value,
          isDeleted: entity.isDeleted,
        })
        .returning([
          'id',
          'integrationProfileId',
          'sourcePath',
          'destinationPath',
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

  async findById(id: UUID): Promise<FieldMapping | null> {
    const result = await this.db
      .selectFrom('etl.field_mappings')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  async findByIntegrationProfileId(profileId: UUID): Promise<FieldMapping[]> {
    const results = await this.db
      .selectFrom('etl.field_mappings')
      .selectAll()
      .where('integrationProfileId', '=', profileId.attributes.value)
      .where('isDeleted', '=', false)
      .orderBy('createdAt', 'asc')
      .execute();

    return results.map(row => this.mapToEntity(row));
  }

  async delete(id: UUID, userId: UUID): Promise<void> {
    await this.db
      .updateTable('etl.field_mappings')
      .set({
        isDeleted: true,
        updatedAt: new Date(),
        updatedBy: userId.attributes.value,
      })
      .where('id', '=', id.attributes.value)
      .execute();
  }

  async deleteByIntegrationProfileId(profileId: UUID, userId: UUID): Promise<void> {
    await this.db
      .updateTable('etl.field_mappings')
      .set({
        isDeleted: true,
        updatedAt: new Date(),
        updatedBy: userId.attributes.value,
      })
      .where('integrationProfileId', '=', profileId.attributes.value)
      .execute();
  }

  // eslint-disable-next-line @typescript-eslint/class-methods-use-this
  private mapToEntity(row: FieldMappingRow): FieldMapping {
    return FieldMapping.create(
      {
        integrationProfileId: new UUID(row.integrationProfileId),
        sourcePath: row.sourcePath,
        destinationPath: row.destinationPath,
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
