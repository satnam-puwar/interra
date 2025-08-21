import type { Kysely } from 'kysely';
import type { GroupRole, IGroupRepository } from '@domain/interfaces/group-repo';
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
}): Group {
  return new Group(
    {
      name: groupData.name,
      description: groupData.description,
      tenantId: new UUID(groupData.tenantId),
      isActive: groupData.isActive,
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

  async save(group: Group): Promise<Group> {
    const existingGroup = await this._client
      .selectFrom('identity.groups')
      .where('id', '=', group.id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (existingGroup) {
      // UPDATE existing group
      const updated = await this._client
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

      return reconstructGroup(updated);
    } else {
      // INSERT new group
      const inserted = await this._client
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
      return reconstructGroup(inserted);
    }
  }

  async getByName(name: string, tenantId: UUID): Promise<Group | null> {
    const group = await this._client
      .selectFrom('identity.groups')
      .where('name', '=', name)
      .where('tenantId', '=', tenantId.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return group ? reconstructGroup(group) : null;
  }

  async getById(id: UUID): Promise<Group | null> {
    const group = await this._client
      .selectFrom('identity.groups')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return group ? reconstructGroup(group) : null;
  }

  async getByTenantId(tenantId: UUID): Promise<Group[]> {
    const groups = await this._client
      .selectFrom('identity.groups')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isActive', '=', true)
      .selectAll()
      .execute();
    return groups.map(reconstructGroup);
  }

  async assignRolesToGroup(groupId: UUID, roleIds: UUID[], actorId: UUID): Promise<void> {
    if (roleIds.length === 0) {
      return Promise.resolve();
    }

    return this._client.transaction().execute(async tx => {
      await tx
        .insertInto('identity.group_roles')
        .values(
          roleIds.map(roleId => ({
            groupId: groupId.attributes.value,
            roleId: roleId.attributes.value,
            createdBy: actorId.attributes.value,
            createdAt: new Date(),
            updatedBy: actorId.attributes.value,
            updatedAt: new Date(),
            isActive: true,
          })),
        )
        .execute();
    });
  }

  // delete group roles from this table
  async removeRolesFromGroup(groupId: UUID): Promise<void> {
    return this._client.transaction().execute(async tx => {
      await tx
        .deleteFrom('identity.group_roles')
        .where('groupId', '=', groupId.attributes.value)
        .execute();
    });
  }

  // get roles by group id  and role ids and name
  async getRolesByGroupId(groupId: UUID): Promise<GroupRole[]> {
    const roles = await this._client
      .selectFrom('identity.roles as r')
      .innerJoin('identity.group_roles as gr', 'r.id', 'gr.roleId')
      .where('gr.groupId', '=', groupId.attributes.value)
      .select(['r.name', 'r.id'])
      .execute();
    return roles.map(role => ({
      id: role.id,
      name: role.name,
    }));
  }
}
