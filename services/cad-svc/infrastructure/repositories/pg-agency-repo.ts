import type { Kysely } from 'kysely';
import type { CadDatabase } from '@infrastructure/database/database';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IAgencyRepository } from '@domain/repositories/agency.repo.interface';

export class PgAgencyRepository implements IAgencyRepository {
  constructor(private readonly db: Kysely<CadDatabase>) {}

  async agencyExists(agencyId: UUID, tenantId: UUID): Promise<boolean> {
    const row = await this.db
      .selectFrom('core.agencies')
      .select('id')
      .where('id', '=', agencyId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirst();
    return row != null;
  }
}
