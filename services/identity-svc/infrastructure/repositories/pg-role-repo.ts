import type { Kysely } from 'kysely';
import type { IRoleRepository, PermissionAttributes } from '@domain/interfaces/role-repo';
import { Role } from '@domain/entities/role';
import type { IdentityDatabase } from '../database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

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
      .innerJoin(
        'identity.tenant_modules',
        'identity.roles.moduleId',
        'identity.tenant_modules.moduleId',
      )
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
      .innerJoin(
        'identity.tenant_modules',
        'identity.roles.moduleId',
        'identity.tenant_modules.moduleId',
      )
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

  async getRoleById(
    tenantId: UUID,
    roleId: UUID,
    opts?: { includePermissions?: boolean },
  ): Promise<{ role: Role; permissions: PermissionAttributes[] } | null> {
    const role = await this._client
      .selectFrom('identity.roles')
      .innerJoin(
        'identity.tenant_modules',
        'identity.roles.moduleId',
        'identity.tenant_modules.moduleId',
      )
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
    let permissions: PermissionAttributes[] = [];
    if (opts === undefined || opts.includePermissions === true) {
      permissions = await this._client
        .selectFrom('identity.role_permissions')
        .innerJoin(
          'identity.permissions',
          'identity.role_permissions.permissionId',
          'identity.permissions.id',
        )
        .select([
          'identity.permissions.id',
          'identity.permissions.name',
          'identity.permissions.description',
          'identity.permissions.isActive',
          'identity.permissions.createdAt',
          'identity.permissions.updatedAt',
          'identity.permissions.createdBy',
          'identity.permissions.updatedBy',
        ])
        .where('identity.role_permissions.roleId', '=', roleId.attributes.value)
        .where('identity.role_permissions.isActive', '=', true)
        .where('identity.permissions.isActive', '=', true)
        .execute();
    }
    return {
      role: reconstructRole(role),
      permissions,
    };
  }
}
