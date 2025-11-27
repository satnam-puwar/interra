import type { Kysely } from 'kysely';
import type { CadDatabase } from '@infrastructure/database/database';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IStateRepository } from '@src/domain/repositories/state.repo.interface';

export class PgStateRepository implements IStateRepository {
  constructor(private readonly db: Kysely<CadDatabase>) {}

  async stateExists(stateId: UUID): Promise<boolean> {
    const row = await this.db
      .selectFrom('lookup.states')
      .select('id')
      .where('id', '=', stateId.attributes.value)
      .executeTakeFirst();
    return row != null;
  }
}
