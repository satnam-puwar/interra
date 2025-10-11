import { sql, type Kysely } from 'kysely';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { StaffTenant } from '@domain/entities/staff-tenant';
import type { IStaffTenantRepository } from '@domain/interfaces/staff-tenant-repo';

export class PgStaffTenantRepo implements IStaffTenantRepository {
  private readonly _client: Kysely<IdentityDatabase>;
  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async save(staffTenant: StaffTenant): Promise<StaffTenant> {
    const attrs = staffTenant.attributes;
    const inserted = await this._client
      .insertInto('identity.staff_tenants')
      .values({
        userId: attrs.userId.attributes.value,
        tenantId: attrs.tenantId.attributes.value,
        isActive: attrs.isActive,
        createdBy: staffTenant.createdBy.attributes.value,
        updatedBy: staffTenant.updatedBy.attributes.value,
        createdAt: sql<Date>`NOW()`,
        updatedAt: sql<Date>`NOW()`,
      })
      .onConflict(oc =>
        oc.columns(['userId', 'tenantId']).doUpdateSet(() => ({
          isActive: sql`excluded.is_active`,
          updatedBy: sql`excluded.updated_by`,
          updatedAt: sql<Date>`NOW()`,
        })),
      )
      .returningAll()
      .executeTakeFirst();

    if (!inserted) throw new Error('Failed to save staff tenant');
    return PgStaffTenantRepo.mapToStaffTenant(inserted as StaffTenantRow);
  }

  async getAllTenantsAndUpdateStaffTenantTable(
    userId: UUID,
    tenants: UUID[],
    defaultTenantId: string,
    assignAll: boolean,
  ): Promise<string[]> {
    let tenantIdsArray: string[];
    tenantIdsArray = tenants.map(t => t.attributes.value);
    //For all tenants, fetch all except default
    if (Boolean(assignAll) && tenantIdsArray.length === 0) {
      const rows = await this._client
        .selectFrom('identity.tenants')
        .select(['id'])
        .where('id', '!=', defaultTenantId)
        .orderBy('identity.tenants.createdAt', 'asc')
        .execute();
      tenantIdsArray = rows.map(r => r.id);
    }
    // Delete rows not in keep set
    const query = this._client
      .deleteFrom('identity.staff_tenants')
      .where('userId', '=', userId.attributes.value)
      .where('tenantId', '!=', defaultTenantId);
    if (tenantIdsArray.length > 0) {
      query.where('tenantId', 'not in', tenantIdsArray);
    }
    await query.execute();
    return tenantIdsArray;
  }

  private static mapToStaffTenant(row: StaffTenantRow): StaffTenant {
    return new StaffTenant(
      {
        userId: new UUID(row.userId),
        tenantId: new UUID(row.tenantId),
        isActive: Boolean(row.isActive),
      },
      {
        id: new UUID(row.id),
        createdAt: new Date(row.createdAt),
        updatedAt: new Date(row.updatedAt),
        createdBy: new UUID(row.createdBy),
        updatedBy: new UUID(row.updatedBy),
      },
    );
  }
}

// Row type for identity.staff_tenants
type StaffTenantRow = {
  id: string;
  userId: string;
  tenantId: string;
  isActive: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
  createdBy: string;
  updatedBy: string;
};
