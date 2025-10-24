import { sql, type Kysely } from 'kysely';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type {
  IStaffTenantRepository,
  CreateStaffTenantData,
  StaffTenantData,
} from '@domain/interfaces/staff-tenant-repo';
import type { User } from '@domain/entities/user';
import type { Role } from '@domain/entities/role';
import type { Tenant } from '@domain/entities/tenant';

export class PgStaffTenantRepo implements IStaffTenantRepository {
  private readonly _client: Kysely<IdentityDatabase>;
  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async saveStaffTenant(payload: {
    userId: UUID;
    tenantIds: UUID[];
    createdBy: UUID;
    updatedBy: UUID;
  }): Promise<void> {
    return this._client.transaction().execute(async trx => {
      const uniqueTenantIds = Array.from(new Set(payload.tenantIds.map(t => t.attributes.value)));

      if (uniqueTenantIds.length > 0) {
        // Insert or update staff-tenant relationships
        await trx
          .insertInto('identity.staff_tenants')
          .values(
            uniqueTenantIds.map(tenantId => ({
              userId: payload.userId.attributes.value,
              tenantId,
              isActive: true,
              createdBy: payload.createdBy.attributes.value,
              createdAt: new Date(),
              updatedBy: payload.updatedBy.attributes.value,
              updatedAt: new Date(),
            })),
          )
          .onConflict(oc =>
            oc.columns(['userId', 'tenantId']).doUpdateSet({
              isActive: true,
              updatedBy: payload.updatedBy.attributes.value,
              updatedAt: new Date(),
            }),
          )
          .execute();
      }
    });
  }

  async saveUserWithTenants(payload: {
    user: User;
    tenants: Tenant[];
  }): Promise<{ user: User; tenants: Tenant[] }> {
    return this._client.transaction().execute(async trx => {
      const { user, tenants } = payload;
      const { roles } = user;

      // Insert or update user
      await trx
        .insertInto('identity.users')
        .values({
          id: user.id.attributes.value,
          authId: user.attributes.authId.attributes.value,
          tenantId: user.attributes.tenantId.attributes.value,
          firstName: user.attributes.firstName,
          middleName: user.attributes.middleName,
          lastName: user.attributes.lastName,
          email: user.attributes.email,
          username: user.attributes.username,
          phoneNumber: user.attributes.phoneNumber,
          isActive: user.attributes.isActive,
          isEmailVerified: user.attributes.emailVerified,
          isDeleted: user.isDeleted,
          createdBy: user.createdBy.attributes.value,
          createdAt: new Date(),
          updatedBy: user.updatedBy.attributes.value,
          updatedAt: new Date(),
        })
        .onConflict(oc =>
          oc.columns(['id']).doUpdateSet({
            authId: user.attributes.authId.attributes.value,
            tenantId: user.attributes.tenantId.attributes.value,
            firstName: user.attributes.firstName,
            middleName: user.attributes.middleName,
            lastName: user.attributes.lastName,
            email: user.attributes.email,
            username: user.attributes.username,
            phoneNumber: user.attributes.phoneNumber,
            isActive: user.attributes.isActive,
            isDeleted: user.isDeleted,
            updatedBy: user.updatedBy.attributes.value,
            updatedAt: new Date(),
          }),
        )
        .execute();

      const uniqueRoleIds = Array.from(new Set(roles.map((r: Role) => r.id.attributes.value)));
      if (uniqueRoleIds.length > 0) {
        await trx
          .insertInto('identity.user_roles')
          .values(
            uniqueRoleIds.map(roleId => ({
              userId: user.id.attributes.value,
              roleId,
              isActive: true,
              createdBy: user.updatedBy.attributes.value,
              createdAt: new Date(),
              updatedBy: user.updatedBy.attributes.value,
              updatedAt: new Date(),
            })),
          )
          .onConflict(oc => oc.columns(['userId', 'roleId']).doNothing())
          .execute();
      }

      // 2. Save staff-tenant relationships
      if (tenants.length > 0) {
        const uniqueTenantIds = Array.from(
          new Set(tenants.map((t: Tenant) => t.id.attributes.value)),
        );

        await trx
          .insertInto('identity.staff_tenants')
          .values(
            uniqueTenantIds.map(tenantId => ({
              userId: user.id.attributes.value,
              tenantId,
              isActive: true,
              createdBy: user.createdBy.attributes.value,
              createdAt: new Date(),
              updatedBy: user.updatedBy.attributes.value,
              updatedAt: new Date(),
            })),
          )
          .onConflict(oc =>
            oc.columns(['userId', 'tenantId']).doUpdateSet({
              isActive: true,
              updatedBy: user.updatedBy.attributes.value,
              updatedAt: new Date(),
            }),
          )
          .execute();
      }

      // Return both user and tenants (tenants already provided from service layer)
      return { user, tenants };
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
