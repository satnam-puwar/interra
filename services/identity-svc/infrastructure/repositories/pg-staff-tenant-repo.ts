import type { Kysely } from 'kysely';
import type { IdentityDatabase } from '../database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

export interface StaffTenantAssignment {
  userId: UUID;
  tenantId: UUID;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class PgStaffTenantRepo {
  constructor(private readonly db: Kysely<IdentityDatabase>) {}

  async assignTenants(userId: UUID, tenantIds: UUID[], actor: UUID): Promise<void> {
    if (tenantIds.length === 0) return;

    const values = tenantIds.map(tid => ({
      userId: userId.attributes.value,
      tenantId: tid.attributes.value,
      isActive: true,
      createdBy: actor.attributes.value,
      updatedBy: actor.attributes.value,
    }));

    await this.db
      .insertInto('identity.staff_tenants')
      .values(values)
      .onConflict(oc =>
        oc.columns(['userId', 'tenantId']).doUpdateSet({
          isActive: true,
          updatedAt: new Date(),
          updatedBy: actor.attributes.value,
        }),
      )
      .execute();
  }

  async getTenantsForUser(userId: UUID): Promise<UUID[]> {
    const rows = await this.db
      .selectFrom('identity.staff_tenants')
      .select(['tenantId'])
      .where('userId', '=', userId.attributes.value)
      .where('isActive', '=', true)
      .execute();
    return rows.map(r => new UUID(r.tenantId));
  }

  async removeTenants(userId: UUID, tenantIds: UUID[], actor: UUID): Promise<void> {
    if (tenantIds.length === 0) return;
    await this.db
      .updateTable('identity.staff_tenants')
      .set({ isActive: false, updatedAt: new Date(), updatedBy: actor.attributes.value })
      .where('userId', '=', userId.attributes.value)
      .where(
        'tenantId',
        'in',
        tenantIds.map(t => t.attributes.value),
      )
      .execute();
  }
}
