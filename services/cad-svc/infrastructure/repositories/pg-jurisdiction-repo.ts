import type { Kysely } from 'kysely';
import type { CadDatabase } from '@infrastructure/database/database';
import type { UUID } from '@intterra/shared-domain/value-objects';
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
}
