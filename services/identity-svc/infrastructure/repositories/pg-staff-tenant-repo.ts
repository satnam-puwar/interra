import { sql, type Kysely } from 'kysely';
import type { Status } from '@domain/interfaces/staff-tenant-repo';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type {
  IStaffTenantRepository,
  CreateStaffTenantData,
  StaffTenantData,
  StaffTenantRow,
  StaffListQueryData,
  StaffListData,
  StaffListItems,
  StaffRole,
  StaffTenant,
} from '@domain/interfaces/staff-tenant-repo';
import type { User } from '@domain/entities/user';
import type { Tenant } from '@domain/entities/tenant';

export class PgStaffTenantRepo implements IStaffTenantRepository {
  private readonly _client: Kysely<IdentityDatabase>;
  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async saveUserWithTenants(payload: { user: User; tenants: Tenant[] }): Promise<{ user: User; tenants: Tenant[] }> {
    try {
      const result = await this._client.transaction().execute(async trx => {
        const { user, tenants } = payload;
        const { roles } = user;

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
              updatedBy: user.updatedBy.attributes.value,
              updatedAt: new Date(),
            }),
          )
          .execute();

        // Only insert roles if there are any
        if (roles.length > 0) {
          await trx
            .insertInto('identity.user_roles')
            .values(
              roles.map(role => ({
                userId: user.id.attributes.value,
                roleId: role.id.attributes.value,
                isActive: true,
                createdBy: user.createdBy.attributes.value,
                createdAt: new Date(),
                updatedBy: user.updatedBy.attributes.value,
                updatedAt: new Date(),
              })),
            )
            .onConflict(oc => oc.columns(['userId', 'roleId']).doNothing())
            .execute();
        }

        // Only insert tenant assignments if there are any
        if (tenants.length > 0) {
          await trx
            .insertInto('identity.staff_tenants')
            .values(
              tenants.map(t => ({
                userId: user.id.attributes.value,
                tenantId: t.id.attributes.value,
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

        return { user, tenants };
      });
      return result;
    } catch (error) {
      throw new Error(`Failed to save staff tenant: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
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
    tenantIdsToKeep: UUID[],
    defaultTenantId: string,
    assignAll: boolean,
  ): Promise<string[]> {
    let tenantIdsArray: string[];
    tenantIdsArray = tenantIdsToKeep.map(t => t.attributes.value);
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

  async getUserTenants(userId: string): Promise<StaffTenant[]> {
    return await this._client
      .selectFrom('identity.staff_tenants')
      .innerJoin('identity.tenants', 'identity.staff_tenants.tenantId', 'identity.tenants.id')
      .select(['identity.tenants.id', 'identity.tenants.name', 'identity.tenants.contactEmail as email'])
      .where('identity.staff_tenants.userId', '=', userId)
      .where('identity.staff_tenants.isActive', '=', true)
      .execute();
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

  private static mapSortField(field: string): string {
    const fieldMap: Record<string, string> = {
      username: 'u.username',
      firstName: 'u.first_name',
      lastName: 'u.last_name',
      email: 'u.email',
      phoneNumber: 'u.phone_number',
      createdAt: 'u.created_at',
      updatedAt: 'u.updated_at',
      isActive: 'u.is_active',
    };
    return fieldMap[field] || 'u.username';
  }

  private static mapUserStatus(isActive: boolean): Status {
    return isActive ? 'active' : 'disabled';
  }

  async getStaff(query: StaffListQueryData): Promise<StaffListData> {
    const { filters = {}, sort, pagination = { page: 1, limit: 20 } } = query;
    const offset = (pagination.page - 1) * pagination.limit;

    // Build the base query starting from users (main table)
    // Join with staff_tenants and tenants to get all details
    let baseQuery = this._client
      .selectFrom('identity.users as u')
      .innerJoin('identity.staff_tenants as st', 'st.userId', 'u.id')
      .innerJoin('identity.tenants as t', 't.id', 'st.tenantId')
      .where('st.isActive', '=', true)
      .where('u.isDeleted', '=', false);

    // Status filter
    if (filters.status && filters.status.length > 0) {
      const conditions = filters.status.map(s => {
        switch (s) {
          case 'active':
            return ['u.isActive', '=', true] as const;
          case 'disabled':
          case 'suspended':
            return ['u.isActive', '=', false] as const;
          default:
            return ['u.isActive', '=', true] as const;
        }
      });

      if (conditions.length === 1) {
        baseQuery = baseQuery.where(conditions[0][0], conditions[0][1], conditions[0][2]);
      } else {
        baseQuery = baseQuery.where(eb => eb.or(conditions.map(([col, op, val]) => eb(col, op, val))));
      }
    }

    // Role filter
    if (filters.roleIds && filters.roleIds.length > 0) {
      baseQuery = baseQuery.where(eb =>
        eb.exists(
          eb
            .selectFrom('identity.user_roles')
            .select('userId')
            .whereRef('identity.user_roles.userId', '=', 'u.id')
            .where('identity.user_roles.roleId', 'in', filters.roleIds!)
            .where('identity.user_roles.isActive', '=', true),
        ),
      );
    }

    // Search filter
    const searchText = filters.search?.trim();
    if (typeof searchText === 'string' && searchText.length > 0) {
      const searchTerm = `%${searchText}%`;
      baseQuery = baseQuery.where(eb =>
        eb.or([
          eb('u.username', 'ilike', searchTerm),
          eb('u.firstName', 'ilike', searchTerm),
          eb('u.lastName', 'ilike', searchTerm),
          eb('u.email', 'ilike', searchTerm),
          sql<boolean>`(u.first_name || ' ' || u.last_name) ilike ${searchTerm}`,
        ]),
      );
    }

    // Get total count of distinct users
    const countResult = await this._client
      .selectFrom(baseQuery.select('u.id').distinctOn('u.id').as('distinct_users'))
      .select(({ fn }) => fn.countAll().as('total'))
      .executeTakeFirst();

    const total = Number(countResult?.total ?? 0);

    if (total === 0) {
      return {
        users: [],
        pagination: {
          total: 0,
          page: pagination.page,
          limit: pagination.limit,
        },
      };
    }

    // Determine sort direction
    const sortDirection = sort?.direction ?? 'asc';

    // Step 1: Get distinct user IDs with pagination applied at database level
    // First, get distinct user IDs from the filtered query
    const distinctUsersSubquery = baseQuery.select('u.id').distinctOn('u.id');

    // For distinctOn, PostgreSQL requires ordering by the distinct column first
    // We'll order by id first, then apply our desired sort in the outer query
    const distinctUserIds = await distinctUsersSubquery.orderBy('u.id', 'asc').select('u.id as userId').execute();

    const allDistinctUserIds = distinctUserIds.map(row => row.userId);

    if (allDistinctUserIds.length === 0) {
      return {
        users: [],
        pagination: {
          total,
          page: pagination.page,
          limit: pagination.limit,
        },
      };
    }

    // Step 2: Get user data for all distinct users, sort, and paginate
    let userDataQuery = this._client
      .selectFrom('identity.users as u')
      .select([
        'u.id as userId',
        'u.username',
        'u.firstName',
        'u.lastName',
        'u.email',
        'u.phoneNumber',
        'u.isActive',
        'u.createdAt',
        'u.updatedAt',
      ])
      .where('u.id', 'in', allDistinctUserIds)
      .where('u.isDeleted', '=', false);

    // Apply sorting
    if (sort) {
      const sortColumn = PgStaffTenantRepo.mapSortField(sort.field);
      userDataQuery = userDataQuery.orderBy(sql.raw(sortColumn), sortDirection);
    } else {
      userDataQuery = userDataQuery.orderBy('u.username', 'asc');
    }

    // Apply pagination at database level
    const paginatedUsersResult = await userDataQuery.limit(pagination.limit).offset(offset).execute();

    const paginatedUserIds = paginatedUsersResult.map(row => row.userId);

    if (paginatedUserIds.length === 0) {
      return {
        users: [],
        pagination: {
          total,
          page: pagination.page,
          limit: pagination.limit,
        },
      };
    }

    // Now fetch user data and tenants only for the paginated users
    const staffTenantsData = await baseQuery
      .where('u.id', 'in', paginatedUserIds)
      .select([
        'u.id as userId',
        'u.username',
        'u.firstName',
        'u.lastName',
        'u.email',
        'u.phoneNumber',
        'u.isActive',
        'u.createdAt',
        'u.updatedAt',
        't.id as tenantId',
        't.name as tenantName',
        't.contactEmail as tenantEmail',
      ])
      .execute();

    // Group by user and aggregate tenants
    const userMap = new Map<
      string,
      {
        user: Omit<StaffListItems, 'roles' | 'tenants'>;
        tenants: StaffTenant[];
      }
    >();

    for (const row of staffTenantsData) {
      if (!userMap.has(row.userId)) {
        userMap.set(row.userId, {
          user: {
            id: row.userId,
            username: row.username,
            firstName: row.firstName,
            lastName: row.lastName,
            email: row.email,
            ...(row.phoneNumber != null && { phoneNumber: row.phoneNumber }),
            status: PgStaffTenantRepo.mapUserStatus(row.isActive),
            isActive: row.isActive,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          },
          tenants: [],
        });
      }
      userMap.get(row.userId)!.tenants.push({
        id: row.tenantId,
        name: row.tenantName,
        email: row.tenantEmail,
      });
    }

    // Fetch roles for paginated users in one query
    const rolesData = await this._client
      .selectFrom('identity.user_roles as ur')
      .innerJoin('identity.roles as r', 'r.id', 'ur.roleId')
      .select(['ur.userId', 'r.id as roleId', 'r.name', 'r.description'])
      .where('ur.userId', 'in', paginatedUserIds)
      .where('ur.isActive', '=', true)
      .execute();

    // Group roles by userId
    const rolesByUser = new Map<string, StaffRole[]>();
    for (const role of rolesData) {
      if (!rolesByUser.has(role.userId)) {
        rolesByUser.set(role.userId, []);
      }
      rolesByUser.get(role.userId)!.push({
        id: role.roleId,
        name: role.name,
        description: role.description,
      });
    }

    // Build final response (maintain sort order from paginatedUserIds)
    const users: StaffListItems[] = paginatedUserIds.map(userId => {
      const data = userMap.get(userId)!;
      return {
        ...data.user,
        roles: rolesByUser.get(userId) ?? [],
        tenants: data.tenants,
      };
    });

    return {
      users,
      pagination: {
        total,
        page: pagination.page,
        limit: pagination.limit,
      },
    };
  }
}
