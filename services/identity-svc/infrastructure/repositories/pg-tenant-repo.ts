import { type Kysely, type SelectQueryBuilder } from 'kysely';
import type {
  ITenantRepository,
  TenantListQueryData,
  TenantListResponseData,
  TenantModuleStatusPayload,
  TenantSortFieldData,
  UserTenantListResponseData,
} from '@domain/interfaces/tenant-repo';
import { Tenant } from '@domain/entities/tenant';
import type { IdentityDatabase } from '../database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

type PrefixedTenantColumn = `identity.tenants.${Extract<keyof IdentityDatabase['identity.tenants'], string>}`;

// Helper function for reconstructing entities (INFRASTRUCTURE LAYER)
function reconstructTenant(tenantData: {
  id: string;
  name: string;
  contactEmail: string;
  contactNumber: string | null;
  address: string | null;
  isActive: boolean;
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  externalAuthId: string | null;
}): Tenant {
  return new Tenant(
    {
      name: tenantData.name,
      contactEmail: tenantData.contactEmail,
      address: tenantData.address,
      contactNumber: tenantData.contactNumber,
      isActive: tenantData.isActive,
      isPublic: tenantData.isPublic,
      externalAuthId: tenantData.externalAuthId !== null ? new UUID(tenantData.externalAuthId) : null,
    },
    {
      id: new UUID(tenantData.id),
      createdAt: tenantData.createdAt,
      updatedAt: tenantData.updatedAt,
      createdBy: new UUID(tenantData.createdBy),
      updatedBy: new UUID(tenantData.updatedBy),
    },
  );
}

export class PgTenantRepo implements ITenantRepository {
  private readonly _client: Kysely<IdentityDatabase>;

  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  // Unified save method (handles both insert and update)
  async save(tenant: Tenant): Promise<Tenant> {
    // Check if tenant exists
    const existingTenant = await this._client
      .selectFrom('identity.tenants')
      .where('id', '=', tenant.id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (existingTenant) {
      // UPDATE existing tenant
      const updated = await this._client
        .updateTable('identity.tenants')
        .set({
          name: tenant.attributes.name,
          contactEmail: tenant.attributes.contactEmail,
          contactNumber: tenant.attributes.contactNumber,
          address: tenant.attributes.address,
          isActive: tenant.attributes.isActive,
          isPublic: tenant.attributes.isPublic,
          updatedBy: tenant.updatedBy.attributes.value,
          updatedAt: new Date(),
        })
        .where('id', '=', tenant.id.attributes.value)
        .returningAll()
        .executeTakeFirstOrThrow();

      return reconstructTenant(updated);
    } else {
      // INSERT new tenant
      const inserted = await this._client
        .insertInto('identity.tenants')
        .values({
          id: tenant.id.attributes.value,
          name: tenant.attributes.name,
          contactEmail: tenant.attributes.contactEmail,
          contactNumber: tenant.attributes.contactNumber,
          address: tenant.attributes.address,
          isActive: tenant.attributes.isActive,
          isPublic: tenant.attributes.isPublic,
          createdBy: tenant.createdBy.attributes.value,
          updatedBy: tenant.updatedBy.attributes.value,
          externalAuthId: tenant.attributes.externalAuthId?.attributes.value,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      return reconstructTenant(inserted);
    }
  }

  async getByName(name: string): Promise<Tenant | null> {
    const tenant = await this._client
      .selectFrom('identity.tenants')
      .where('name', '=', name)
      .selectAll()
      .executeTakeFirst();

    return tenant ? reconstructTenant(tenant) : null;
  }

  async getAllTenants(): Promise<Tenant[]> {
    const rows = await this._client
      .selectFrom('identity.tenants')
      .selectAll()
      .orderBy('identity.tenants.createdAt', 'asc')
      .execute();

    return rows.map(row => reconstructTenant(row));
  }

  async getById(id: UUID): Promise<Tenant | null> {
    const tenant = await this._client
      .selectFrom('identity.tenants')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return tenant ? reconstructTenant(tenant) : null;
  }

  async enableModuleForTenant(input: { tenantId: UUID; moduleId: UUID; enabledBy: UUID }): Promise<void> {
    await this._client
      .insertInto('identity.tenant_modules')
      .values({
        tenantId: input.tenantId.attributes.value,
        moduleId: input.moduleId.attributes.value,
        isActive: true,
        createdBy: input.enabledBy.attributes.value,
        updatedBy: input.enabledBy.attributes.value,
      })
      .execute();
  }

  async getTenantModules(id: UUID): Promise<
    Array<{
      id: UUID;
      name: string;
      description: string | null;
      isActive: boolean;
    }>
  > {
    const modules = await this._client
      .selectFrom('identity.tenant_modules')
      .innerJoin('identity.modules', 'identity.tenant_modules.moduleId', 'identity.modules.id')
      .select([
        'identity.modules.id as id',
        'identity.modules.name',
        'identity.modules.description',
        'identity.tenant_modules.isActive',
      ])
      .where('identity.tenant_modules.tenantId', '=', id.attributes.value)
      .execute();

    return modules.map(module => ({ ...module, id: new UUID(module.id) }));
  }

  // Upsert tenant module status so it works when the entry does not exist
  async setTenantModuleStatus(payload: TenantModuleStatusPayload): Promise<void> {
    await this._client.transaction().execute(async trx => {
      // Update tenant module status
      await trx
        .insertInto('identity.tenant_modules')
        .values({
          tenantId: payload.tenant_id.attributes.value,
          moduleId: payload.module_id.attributes.value,
          isActive: payload.status,
          createdBy: payload.actorId.attributes.value,
          updatedBy: payload.actorId.attributes.value,
        })
        .onConflict(oc =>
          oc.columns(['tenantId', 'moduleId']).doUpdateSet({
            isActive: payload.status,
            updatedBy: payload.actorId.attributes.value,
            updatedAt: new Date(),
          }),
        )
        .execute();

      // Update all user roles for users under this tenant and module to match the module status
      // Upsert user_roles for all users in tenant × all active roles in module
      await trx
        .insertInto('identity.user_roles')
        .columns(['userId', 'roleId', 'isActive', 'createdBy', 'updatedBy'])
        .expression(eb =>
          eb
            .selectFrom('identity.users')
            .crossJoin('identity.roles')
            .select([
              'identity.users.id as userId',
              'identity.roles.id as roleId',
              eb.val(payload.status).as('isActive'),
              eb.val(payload.actorId.attributes.value).as('createdBy'),
              eb.val(payload.actorId.attributes.value).as('updatedBy'),
            ])
            .where('identity.users.tenantId', '=', payload.tenant_id.attributes.value)
            .where('identity.roles.moduleId', '=', payload.module_id.attributes.value)
            .where('identity.roles.isActive', '=', true),
        )
        .onConflict(oc =>
          oc.columns(['userId', 'roleId']).doUpdateSet({
            isActive: payload.status,
            updatedBy: payload.actorId.attributes.value,
            updatedAt: new Date(),
          }),
        )
        .execute();
    });
  }

  async searchTenantsWithModules(query: TenantListQueryData): Promise<TenantListResponseData> {
    const { filters = {}, sort, pagination = { page: 1, limit: 20 } } = query;
    const offset = (pagination.page - 1) * pagination.limit;

    // Build base query function to apply common filters
    const buildBaseQuery = (): SelectQueryBuilder<IdentityDatabase, 'identity.tenants', {}> => {
      let baseQuery = this._client.selectFrom('identity.tenants');

      // Apply filters
      if (filters.isActive !== undefined) {
        baseQuery = baseQuery.where('identity.tenants.isActive', '=', filters.isActive);
      }

      // Apply search filter
      const searchText = filters.search?.trim();
      if (searchText !== undefined && searchText !== null && searchText.length > 0) {
        const searchTerm = `%${searchText}%`;
        baseQuery = baseQuery.where(eb =>
          eb.or([
            eb('identity.tenants.name', 'ilike', searchTerm),
            eb('identity.tenants.contactEmail', 'ilike', searchTerm),
            eb('identity.tenants.contactNumber', 'ilike', searchTerm),
            eb('identity.tenants.address', 'ilike', searchTerm),
          ]),
        );
      }

      return baseQuery;
    };

    // Get total count
    const totalResult = await buildBaseQuery()
      .select(({ fn }) => [fn.countAll().as('total')])
      .executeTakeFirst();

    const total = Number(totalResult?.total ?? 0);

    // Build query for data fetch
    let dataQuery = buildBaseQuery();

    // Apply sorting
    if (sort) {
      const sortColumn = PgTenantRepo.mapSortField(sort.field);
      dataQuery = dataQuery.orderBy(sortColumn, sort.direction);
    } else {
      // Default sort by name
      dataQuery = dataQuery.orderBy('identity.tenants.name', 'asc');
    }

    // Apply pagination and select fields
    const tenants = await dataQuery
      .select([
        'identity.tenants.id',
        'identity.tenants.name',
        'identity.tenants.contactEmail',
        'identity.tenants.contactNumber',
        'identity.tenants.address',
        'identity.tenants.isActive',
        'identity.tenants.isPublic',
        'identity.tenants.createdAt',
        'identity.tenants.updatedAt',
      ])
      .limit(pagination.limit)
      .offset(offset)
      .execute();

    // Fetch modules for each tenant
    const tenantListItems = await Promise.all(
      tenants.map(async tenant => {
        const modules = await this.getTenantModulesData(tenant.id);

        return {
          id: tenant.id,
          name: tenant.name,
          description: null, // Not in current schema, but expected by interface
          contactEmail: tenant.contactEmail,
          ...(tenant.contactNumber != null &&
            tenant.contactNumber.trim() !== '' && { contactNumber: tenant.contactNumber }),
          ...(tenant.address != null && tenant.address.trim() !== '' && { address: tenant.address }),
          isActive: tenant.isActive,
          isPublic: tenant.isPublic,
          createdAt: tenant.createdAt,
          updatedAt: tenant.updatedAt,
          modules,
        };
      }),
    );

    return {
      tenants: tenantListItems,
      pagination: {
        total,
        page: pagination.page,
        limit: pagination.limit,
      },
    };
  }

  async getTenantsByUserId(userId: UUID, query: TenantListQueryData): Promise<UserTenantListResponseData> {
    const { filters = {}, sort, pagination = { page: 1, limit: 20 } } = query;
    const offset = (pagination.page - 1) * pagination.limit;

    // Build base query function to apply common filters
    // Join with staff_tenants to get only tenants associated with the user
    const buildBaseQuery = (): SelectQueryBuilder<IdentityDatabase, 'identity.tenants', {}> => {
      let baseQuery = this._client
        .selectFrom('identity.tenants')
        .innerJoin('identity.staff_tenants', 'identity.tenants.id', 'identity.staff_tenants.tenantId')
        .where('identity.staff_tenants.userId', '=', userId.attributes.value);

      // Apply filters
      if (filters.isActive !== undefined) {
        baseQuery = baseQuery.where('identity.tenants.isActive', '=', filters.isActive);
      }

      // Apply search filter
      const searchText = filters.search?.trim();
      if (searchText !== undefined && searchText !== null && searchText.length > 0) {
        const searchTerm = `%${searchText}%`;
        baseQuery = baseQuery.where(eb =>
          eb.or([
            eb('identity.tenants.name', 'ilike', searchTerm),
            eb('identity.tenants.contactEmail', 'ilike', searchTerm),
            eb('identity.tenants.contactNumber', 'ilike', searchTerm),
            eb('identity.tenants.address', 'ilike', searchTerm),
          ]),
        );
      }

      return baseQuery;
    };

    // Get total count
    const totalResult = await buildBaseQuery()
      .select(({ fn }) => [fn.countAll().as('total')])
      .executeTakeFirst();

    const total = Number(totalResult?.total ?? 0);

    // Build query for data fetch
    let dataQuery = buildBaseQuery();

    // Apply sorting
    if (sort) {
      const sortColumn = PgTenantRepo.mapSortField(sort.field);
      dataQuery = dataQuery.orderBy(sortColumn, sort.direction);
    } else {
      // Default sort by name
      dataQuery = dataQuery.orderBy('identity.tenants.name', 'asc');
    }

    // Apply pagination and select fields
    const tenants = await dataQuery
      .select([
        'identity.tenants.id',
        'identity.tenants.name',
        'identity.tenants.contactEmail',
        'identity.tenants.contactNumber',
        'identity.tenants.address',
        'identity.tenants.isActive',
        'identity.tenants.isPublic',
        'identity.tenants.createdAt',
        'identity.tenants.updatedAt',
      ])
      .limit(pagination.limit)
      .offset(offset)
      .execute();

    // Map tenants without fetching modules (modules filtered out in DTO layer)
    const tenantListItems = tenants.map(tenant => {
      return {
        id: tenant.id,
        name: tenant.name,
        description: null, // Not in current schema, but expected by interface
        contactEmail: tenant.contactEmail,
        ...(tenant.contactNumber != null &&
          tenant.contactNumber.trim() !== '' && { contactNumber: tenant.contactNumber }),
        ...(tenant.address != null && tenant.address.trim() !== '' && { address: tenant.address }),
        isActive: tenant.isActive,
        isPublic: tenant.isPublic,
        createdAt: tenant.createdAt,
        updatedAt: tenant.updatedAt,
      };
    });

    return {
      tenants: tenantListItems,
      pagination: {
        total,
        page: pagination.page,
        limit: pagination.limit,
      },
    };
  }

  private async getTenantModulesData(tenantId: string): Promise<
    Array<{
      id: string;
      name: string;
      description: string | null;
      isActive: boolean;
    }>
  > {
    const modules = await this._client
      .selectFrom('identity.tenant_modules')
      .innerJoin('identity.modules', 'identity.tenant_modules.moduleId', 'identity.modules.id')
      .select([
        'identity.modules.id as id',
        'identity.modules.name',
        'identity.modules.description',
        'identity.tenant_modules.isActive',
      ])
      .where('identity.tenant_modules.tenantId', '=', tenantId)
      .execute();

    return modules.map(module => ({
      id: module.id,
      name: module.name,
      description: module.description,
      isActive: module.isActive,
    }));
  }

  private static mapSortField(field: TenantSortFieldData): PrefixedTenantColumn {
    const fieldMap: Record<TenantSortFieldData, PrefixedTenantColumn> = {
      createdAt: 'identity.tenants.createdAt',
      updatedAt: 'identity.tenants.updatedAt',
      isActive: 'identity.tenants.isActive',
    };
    return fieldMap[field];
  }

  async delete(id: UUID): Promise<void> {
    await this._client.deleteFrom('identity.tenants').where('id', '=', id.attributes.value).execute();
  }
}
