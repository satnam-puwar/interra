import type { Kysely } from 'kysely';
import type { IdentityDatabase } from '../database/database';
import type { IStaffRepository } from '@domain/interfaces';
import type { UUID } from '@intterra/shared-domain/value-objects';

export class PgStaffRepo implements IStaffRepository {
  private readonly _client: Kysely<IdentityDatabase>;

  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async saveStaffTenant(payload: {
    userId: UUID;
    tenantId: UUID;
    isActive: boolean;
    createdBy: UUID;
    updatedBy: UUID;
  }): Promise<void> {
    const now = new Date();

    return this._client.transaction().execute(async trx => {
      await trx
        .insertInto('identity.staff_tenants')
        .values({
          userId: payload.userId.attributes.value,
          tenantId: payload.tenantId.attributes.value,
          isActive: payload.isActive,
          createdBy: payload.createdBy.attributes.value,
          updatedBy: payload.updatedBy.attributes.value,
          createdAt: now,
          updatedAt: now,
        })
        .execute();
    });
  }
}
