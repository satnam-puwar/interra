import type { Kysely } from 'kysely';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import { Group } from '@domain/entities/group';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

function reconstructGroup(groupData: {
  id: string;
  name: string;
  description: string | null;
  tenantId: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  roleIds?: string[];
}): Group {
  return new Group(
    {
      name: groupData.name,
      description: groupData.description,
      tenantId: new UUID(groupData.tenantId),
      isActive: groupData.isActive,
      roleIds: groupData.roleIds?.map(id => new UUID(id)) ?? [],
    },
    {
      id: new UUID(groupData.id),
      createdAt: groupData.createdAt,
      updatedAt: groupData.updatedAt,
      createdBy: new UUID(groupData.createdBy),
      updatedBy: new UUID(groupData.updatedBy),
    },
  );
}

export class PgGroupRepo implements IGroupRepository {
  private readonly _client: Kysely<IdentityDatabase>;
  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  private async getRoleIdsByGroupId(groupId: string): Promise<string[]> {
    const roleIds = await this._client
      .selectFrom('identity.group_roles')
      .where('groupId', '=', groupId)
      .select('roleId')
      .execute();

    return roleIds.map(role => role.roleId);
  }

  async save(group: Group): Promise<Group> {
    return this._client.transaction().execute(async tx => {
      const existingGroup = await tx
        .selectFrom('identity.groups')
        .where('id', '=', group.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      let savedGroup: any;

      if (existingGroup) {
        // UPDATE existing group
        savedGroup = await tx
          .updateTable('identity.groups')
          .set({
            name: group.attributes.name,
            description: group.attributes.description,
            tenantId: group.attributes.tenantId.attributes.value,
            isActive: group.attributes.isActive,
            updatedBy: group.updatedBy.attributes.value,
            updatedAt: new Date(),
          })
          .where('id', '=', group.id.attributes.value)
          .returningAll()
          .executeTakeFirstOrThrow();
      } else {
        // INSERT new group
        savedGroup = await tx
          .insertInto('identity.groups')
          .values({
            id: group.id.attributes.value,
            name: group.attributes.name,
            description: group.attributes.description,
            tenantId: group.attributes.tenantId.attributes.value,
            isActive: group.attributes.isActive,
            createdBy: group.createdBy.attributes.value,
            createdAt: new Date(),
            updatedBy: group.updatedBy.attributes.value,
            updatedAt: new Date(),
          })
          .returningAll()
          .executeTakeFirstOrThrow();
      }

      // Handle roles
      const roleIds = group.getRoleIds();

      await tx
        .deleteFrom('identity.group_roles')
        .where('groupId', '=', group.id.attributes.value)
        .execute();

      const uniqueRoleIds = Array.from(new Set(roleIds.map(r => r.attributes.value)));
      if (uniqueRoleIds.length > 0) {
        // Insert new roles
        await tx
          .insertInto('identity.group_roles')
          .values(
            uniqueRoleIds.map(roleId => ({
              groupId: group.id.attributes.value,
              roleId,
              createdBy: group.updatedBy.attributes.value,
              createdAt: new Date(),
              updatedBy: group.updatedBy.attributes.value,
              updatedAt: new Date(),
            })),
          )
          .onConflict(oc => oc.columns(['groupId', 'roleId']).doNothing())
          .execute();
      }

      // Get the saved group with role IDs
      const roleIdsArray = roleIds.map(roleId => roleId.attributes.value);

      return reconstructGroup({
        ...savedGroup,
        roleIds: roleIdsArray,
      });
    });
  }

  async getByName(name: string, tenantId: UUID): Promise<Group | null> {
    const group = await this._client
      .selectFrom('identity.groups')
      .where('name', '=', name)
      .where('tenantId', '=', tenantId.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (!group) return null;

    // Get role IDs for this group
    const roleIds = await this.getRoleIdsByGroupId(group.id);

    return reconstructGroup({
      ...group,
      roleIds,
    });
  }

  async getById(id: UUID): Promise<Group | null> {
    const group = await this._client
      .selectFrom('identity.groups')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (!group) return null;

    // Get role IDs for this group
    const roleIds = await this.getRoleIdsByGroupId(group.id);

    return reconstructGroup({
      ...group,
      roleIds,
    });
  }

  async getByTenantId(tenantId: UUID): Promise<Group[]> {
    const groups = await this._client
      .selectFrom('identity.groups')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isActive', '=', true)
      .selectAll()
      .execute();

    // Get role IDs for all groups
    const groupIds = groups.map(group => group.id);
    const groupRoles =
      groupIds.length > 0
        ? await this._client
            .selectFrom('identity.group_roles')
            .where('groupId', 'in', groupIds)
            .select(['groupId', 'roleId'])
            .execute()
        : [];

    // Group roles by groupId
    const rolesByGroup = groupRoles.reduce(
      (acc, role) => {
        acc[role.groupId] ??= [];
        acc[role.groupId].push(role.roleId);
        return acc;
      },
      {} as Record<string, string[]>,
    );

    return groups.map(group =>
      reconstructGroup({
        ...group,
        roleIds: rolesByGroup[group.id] ?? [],
      }),
    );
  }
}
