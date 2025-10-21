import { sql, type Kysely } from 'kysely';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type {
  IStaffTenantRepository,
  CreateStaffTenantData,
  StaffTenantData,
} from '@domain/interfaces/staff-tenant-repo';

export class PgStaffTenantRepo implements IStaffTenantRepository {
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

  async save(input: CreateStaffTenantData, userId: UUID): Promise<StaffTenantData> {
    const inserted = await this._client
      .insertInto('identity.staff_tenants')
      .values({
        userId: input.userId.attributes.value,
        tenantId: input.tenantId.attributes.value,
        isActive: input.isActive,
        createdBy: userId.attributes.value,
        updatedBy: userId.attributes.value,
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
    return PgStaffTenantRepo.mapToAssignment(inserted as StaffTenantRow);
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
    let query = this._client
      .deleteFrom('identity.staff_tenants')
      .where('userId', '=', userId.attributes.value)
      .where('tenantId', '!=', defaultTenantId);
    if (tenantIdsArray.length > 0) {
      query = query.where('tenantId', 'not in', tenantIdsArray);
    }
    await query.execute();
    return tenantIdsArray;
  }

  private static mapToAssignment(row: StaffTenantRow): StaffTenantData {
    return {
      id: new UUID(row.id),
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
      createdBy: new UUID(row.createdBy),
      updatedBy: new UUID(row.updatedBy),
      attributes: {
        userId: new UUID(row.userId),
        tenantId: new UUID(row.tenantId),
        isActive: Boolean(row.isActive),
      },
    };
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
