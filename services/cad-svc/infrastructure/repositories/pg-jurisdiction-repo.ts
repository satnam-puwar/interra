import type { Kysely } from 'kysely';
import type { CadDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IJurisdictionRepository } from '@src/domain/repositories/jurisdiction.repo.interface';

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

  async getJurisdictionByIds(ids: UUID[], tenantId: UUID): Promise<{ id: UUID; parentId: UUID | null }[]> {
    // Fetch rows matching the desired IDs within the tenant. Also we need to take the parent ID from the jurisdiction_type table.
    const idValues = ids.map(id => id.attributes.value);
    const rows = await this.db
      .selectFrom('cad_core.jurisdictions as j')
      .innerJoin('cad_core.jurisdiction_type as jt', 'j.jurisdictionType', 'jt.id')
      .selectAll()
      .where('j.id', 'in', idValues)
      .where('j.tenantId', '=', tenantId.attributes.value)
      .execute();

    // Map the results to the expected return type
    return rows.map(row => ({
      id: new UUID(row.id),
      parentId: row.jurisdictionTypeParent !== null ? new UUID(row.jurisdictionTypeParent) : null,
    }));
  }
}
