import { type Kysely, type Selectable } from 'kysely';
import type { ICauseOfFireRepository } from '@domain/interfaces';
import { CauseOfFire } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

function reconstructCauseOfFire(
  causeOfFireData: Selectable<IncidentDatabase['core.cause_of_fire']>,
): CauseOfFire {
  return new CauseOfFire(
    {
      tenantId: new UUID(causeOfFireData.tenantId),
      value: causeOfFireData.value,
      description: causeOfFireData.description ?? undefined,
      active: causeOfFireData.active ?? true,
    },
    {
      id: new UUID(causeOfFireData.id),
      createdAt: causeOfFireData.createdAt,
      updatedAt: causeOfFireData.updatedAt,
      createdBy: new UUID(causeOfFireData.createdBy),
      updatedBy: new UUID(causeOfFireData.updatedBy),
    },
  );
}

export class PgCauseOfFireRepo implements ICauseOfFireRepository {
  private readonly _client: Kysely<IncidentDatabase>;

  constructor(client: Kysely<IncidentDatabase>) {
    this._client = client;
  }

  async getByTenantId(tenantId: UUID): Promise<CauseOfFire[]> {
    const causeOfFires = await this._client
      .selectFrom('core.cause_of_fire')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('deletedAt', 'is', null)
      .where('active', '=', true)
      .selectAll()
      .orderBy('value', 'asc')
      .execute();

    return causeOfFires.map(reconstructCauseOfFire);
  }
}
