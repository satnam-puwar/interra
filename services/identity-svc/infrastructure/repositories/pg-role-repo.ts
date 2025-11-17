import type { Kysely } from 'kysely';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import { Role } from '@domain/entities/role';
import type { IdentityDatabase } from '../database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { RoleListQuery, RoleListResponse } from '@domain/interfaces/role-service';

function reconstructRole(roleData: {
  id: string;
  name: string;
  description: string | null;
  moduleId: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
}): Role {
  return new Role(
    {
      name: roleData.name,
      description: roleData.description,
      moduleId: new UUID(roleData.moduleId),
      isActive: roleData.isActive,
    },
    {
      id: new UUID(roleData.id),
      createdAt: roleData.createdAt,
      updatedAt: roleData.updatedAt,
      createdBy: new UUID(roleData.createdBy),
      updatedBy: new UUID(roleData.updatedBy),
    },
  );
}

export class PgRoleRepo implements IRoleRepository {
  private readonly _client: Kysely<IdentityDatabase>;

  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async getById(id: UUID): Promise<Role | null> {
    const role = await this._client
      .selectFrom('identity.roles')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return role ? reconstructRole(role) : null;
  }

  async getByName(name: string): Promise<Role | null> {
    const role = await this._client
      .selectFrom('identity.roles')
      .where('name', '=', name)
      .selectAll()
      .executeTakeFirst();

    return role ? reconstructRole(role) : null;
  }

  async getRolesByNames(names: string[], tenantId: UUID): Promise<Role[]> {
    const roles = await this._client
      .selectFrom('identity.roles')
      .innerJoin('identity.tenant_modules', 'identity.roles.moduleId', 'identity.tenant_modules.moduleId')
      .select([
        'identity.roles.id',
        'identity.roles.name',
        'identity.roles.description',
        'identity.roles.moduleId',
        'identity.roles.isActive',
        'identity.roles.createdAt',
        'identity.roles.updatedAt',
        'identity.roles.createdBy',
        'identity.roles.updatedBy',
      ])
      .where('identity.tenant_modules.tenantId', '=', tenantId.attributes.value)
      .where('identity.roles.isActive', '=', true)
      .where('identity.tenant_modules.isActive', '=', true)
      .where('identity.roles.name', 'in', names)
      .execute();

    return roles.map(reconstructRole);
  }

  async getRolesByTenant(tenantId: UUID): Promise<Role[]> {
    const roles = await this._client
      .selectFrom('identity.roles')
      .innerJoin('identity.tenant_modules', 'identity.roles.moduleId', 'identity.tenant_modules.moduleId')
      .select([
        'identity.roles.id',
        'identity.roles.name',
        'identity.roles.description',
        'identity.roles.moduleId',
        'identity.roles.isActive',
        'identity.roles.createdAt',
        'identity.roles.updatedAt',
        'identity.roles.createdBy',
        'identity.roles.updatedBy',
      ])
      .where('identity.tenant_modules.tenantId', '=', tenantId.attributes.value)
      .where('identity.roles.isActive', '=', true)
      .where('identity.tenant_modules.isActive', '=', true)
      .execute();

    return roles.map(reconstructRole);
  }

  async getRoleById(tenantId: UUID, roleId: UUID): Promise<{ role: Role } | null> {
    const role = await this._client
      .selectFrom('identity.roles')
      .innerJoin('identity.tenant_modules', 'identity.roles.moduleId', 'identity.tenant_modules.moduleId')
      .select([
        'identity.roles.id',
        'identity.roles.name',
        'identity.roles.description',
        'identity.roles.moduleId',
        'identity.roles.isActive',
        'identity.roles.createdAt',
        'identity.roles.updatedAt',
        'identity.roles.createdBy',
        'identity.roles.updatedBy',
      ])
      .where('identity.tenant_modules.tenantId', '=', tenantId.attributes.value)
      .where('identity.tenant_modules.isActive', '=', true)
      .where('identity.roles.id', '=', roleId.attributes.value)
      .where('identity.roles.isActive', '=', true)
      .executeTakeFirst();
    if (!role) return null;
    return {
      role: reconstructRole(role),
    };
  }

  async getRolesByIds(tenantId: UUID, roleIds: UUID[]): Promise<Role[]> {
    if (roleIds.length === 0) {
      return [];
    }

    const roles = await this._client
      .selectFrom('identity.roles')
      .innerJoin('identity.tenant_modules', 'identity.roles.moduleId', 'identity.tenant_modules.moduleId')
      .select([
        'identity.roles.id',
        'identity.roles.name',
        'identity.roles.description',
        'identity.roles.moduleId',
        'identity.roles.isActive',
        'identity.roles.createdAt',
        'identity.roles.updatedAt',
        'identity.roles.createdBy',
        'identity.roles.updatedBy',
      ])
      .where('identity.tenant_modules.tenantId', '=', tenantId.attributes.value)
      .where('identity.tenant_modules.isActive', '=', true)
      .where(
        'identity.roles.id',
        'in',
        roleIds.map(id => id.attributes.value),
      )
      .where('identity.roles.isActive', '=', true)
      .execute();

    return roles.map(reconstructRole);
  }

  async getRolesByModules(moduleIds: UUID[], tenantId: UUID): Promise<Role[]> {
    if (moduleIds.length === 0) {
      return [];
    }

    return this._client
      .selectFrom('identity.roles')
      .innerJoin('identity.tenant_modules', 'identity.roles.moduleId', 'identity.tenant_modules.moduleId')
      .select([
        'identity.roles.id',
        'identity.roles.name',
        'identity.roles.description',
        'identity.roles.moduleId',
        'identity.roles.isActive',
        'identity.roles.createdAt',
        'identity.roles.updatedAt',
        'identity.roles.createdBy',
        'identity.roles.updatedBy',
      ])
      .where('identity.tenant_modules.tenantId', '=', tenantId.attributes.value)
      .where('identity.tenant_modules.isActive', '=', true)
      .where(
        'identity.roles.moduleId',
        'in',
        moduleIds.map(id => id.attributes.value),
      )
      .where('identity.roles.isActive', '=', true)
      .execute()
      .then(roles => roles.map(reconstructRole));
  }

  async getRolesPaginated(query: RoleListQuery): Promise<RoleListResponse> {
    // Parse and validate page
    let page = Number(query.page);
    if (!Number.isInteger(page) || page < 1) {
      page = 1;
    }

    // Parse and validate limit
    let limit = Number(query.limit);
    if (!Number.isInteger(limit) || limit < 1) {
      limit = 20;
    } else if (limit > 100) {
      limit = 100; // Cap at maximum
    }

    const offset = (page - 1) * limit;

    const allowedSortFields = ['name', 'createdAt', 'updatedAt', 'isActive'] as const;
    let dbQuery = this._client
      .selectFrom('identity.roles')
      .innerJoin('identity.tenant_modules', 'identity.roles.moduleId', 'identity.tenant_modules.moduleId')
      .select([
        'identity.roles.id',
        'identity.roles.name',
        'identity.roles.description',
        'identity.roles.moduleId',
        'identity.roles.isActive',
        'identity.roles.createdAt',
        'identity.roles.updatedAt',
        'identity.roles.createdBy',
        'identity.roles.updatedBy',
      ])
      .where('identity.tenant_modules.tenantId', '=', query.tenantId.attributes.value)
      .where('identity.tenant_modules.isActive', '=', true);

    dbQuery = dbQuery.where('identity.roles.isActive', '=', query.isActive ?? true);

    if (typeof query.search === 'string' && query.search.trim().length > 0) {
      dbQuery = dbQuery.where('identity.roles.name', 'ilike', `%${query.search.trim()}%`);
    }

    const countResult = await dbQuery
      .clearSelect()
      .select(({ fn }) => [fn.countAll().as('total')])
      .executeTakeFirst();
    const total = countResult?.total !== undefined ? Number(countResult.total) : 0;
    // For paginated results
    let pagedQuery = dbQuery;
    if (query.sortBy && allowedSortFields.includes(query.sortBy)) {
      pagedQuery = pagedQuery.orderBy(`identity.roles.${query.sortBy}`, query.sortDir === 'desc' ? 'desc' : 'asc');
    } else {
      pagedQuery = pagedQuery.orderBy('identity.roles.name', 'asc');
    }
    const roles = await pagedQuery.offset(offset).limit(limit).execute();
    return {
      roles: roles.map(reconstructRole),
      pagination: {
        total,
        page,
        limit,
      },
    };
  }
}
