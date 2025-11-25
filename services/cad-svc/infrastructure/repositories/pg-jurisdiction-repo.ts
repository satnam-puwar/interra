import type { Kysely } from 'kysely';
import type { CadDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IJurisdictionRepository } from '@src/domain/repositories/jurisdiction.repo.interface';
import { Jurisdiction } from '@domain/entities/jurisdiction.entity';
import type { EntityMetadata } from '@intterra/shared-domain/entities';

export class PgJurisdictionRepository implements IJurisdictionRepository {
  constructor(private readonly db: Kysely<CadDatabase>) {}

  async jurisdictionExists(jurisdictionId: UUID, tenantId: UUID): Promise<boolean> {
    const row = await this.db
      .selectFrom('cad_core.jurisdictions')
      .select('id')
      .where('id', '=', jurisdictionId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirst();
    return row != null;
  }

  async getJurisdictionByIds(ids: UUID[], tenantId: UUID): Promise<Jurisdiction[]> {
    if (ids.length === 0) return [];
    // Fetch rows matching the desired IDs within the tenant. Also we need to take the parent ID from the jurisdiction_type table.
    const idValues = ids.map(id => id.attributes.value);
    const rows = await this.db
      .selectFrom('cad_core.jurisdictions as j')
      .innerJoin('cad_core.jurisdiction_type as jt', 'j.jurisdictionType', 'jt.id')
      .select([
        'j.id as jurisdictionId',
        'jt.jurisdictionTypeParent as jurisdictionTypeParent',
        'j.tenantId as tenantId',
        'j.value as value',
        'j.description as description',
        'j.version as version',
        'j.status as status',
        'j.jurisdictionType as jurisdictionType',
        'j.geometryStyle as geometryStyle',
        'j.geom as geom',
        'j.createdBy as createdBy',
        'j.updatedBy as updatedBy',
        'j.createdAt as createdAt',
        'j.updatedAt as updatedAt',
        'j.isDeleted as isDeleted',
      ])
      .where('j.id', 'in', idValues)
      .where('j.tenantId', '=', tenantId.attributes.value)
      .execute();
    return rows.map(row => {
      const metadata: EntityMetadata = {
        id: new UUID(row.jurisdictionId),
        createdBy: new UUID(row.createdBy),
        updatedBy: new UUID(row.updatedBy),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        isDeleted: row.isDeleted,
      };
      return Jurisdiction.create(
        {
          tenantId: new UUID(row.tenantId),
          value: row.value,
          description: row.description,
          version: row.version,
          status: row.status,
          jurisdictionType: new UUID(row.jurisdictionType),
          geometryStyle: new UUID(row.geometryStyle),
          geom: row.geom,
          parentId: row.jurisdictionTypeParent !== null ? new UUID(row.jurisdictionTypeParent) : null,
        },
        metadata,
      );
    });
  }
}
