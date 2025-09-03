import { sql, type Kysely, type Selectable } from 'kysely';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import { Group } from '@domain/entities/group';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
// import type { GroupMemberDto } from '@app/dtos/group';

function reconstructGroup(
  groupData: Selectable<IdentityDatabase['identity.groups']> & { roleIds?: string[] },
): Group {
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
      // Use an upsert to insert or update the group in one statement
      const savedGroup = await tx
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
        .onConflict(oc =>
          oc.columns(['id']).doUpdateSet({
            name: group.attributes.name,
            description: group.attributes.description,
            tenantId: group.attributes.tenantId.attributes.value,
            isActive: group.attributes.isActive,
            // preserve createdBy/createdAt, update updatedBy/updatedAt
            updatedBy: group.updatedBy.attributes.value,
            updatedAt: new Date(),
          }),
        )
        .returningAll()
        .executeTakeFirstOrThrow();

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
      // use LEFT JOIN so groups without any roles are still returned
      .leftJoin('identity.group_roles', 'identity.groups.id', 'identity.group_roles.groupId')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isActive', '=', true)
      .selectAll('identity.groups')
      // coalesce to an empty UUID array when there are no roles
      .select(
        sql<string[]>`coalesce(array_agg("identity"."group_roles"."role_id"), ARRAY[]::uuid[])`.as(
          'roleIds',
        ),
      )
      .groupBy('identity.groups.id')
      .execute();

    return groups.map(reconstructGroup);
  }

  async getGroupMembers(
    groupId: string,
    search?: string,
    page?: number,
    pageSize?: number,
  ): Promise<{ members: Array<{ userId: string; groupId: string }>; total: number }> {
    const offset = page != null && pageSize != null ? (page - 1) * pageSize : 0;
    const limit = pageSize ?? 20;

    // 1. First query: Get the total count of rows
    const totalCountResult = await this._client
      .selectFrom('identity.users_groups')
      .where('groupId', '=', groupId)
      .select(({ fn }) => [fn.countAll().as('total')])
      .executeTakeFirst();

    const total = Number(totalCountResult?.total) || 0;

    const paginatedResults = await this._client
      .selectFrom('identity.users_groups as ug')
      .selectAll()
      .where('ug.groupId', '=', groupId)
      .select(['ug.groupId as groupId', 'ug.userId as userId'])
      .orderBy('ug.createdAt', 'asc')
      .limit(limit)
      .offset(offset)
      .execute();

    console.log('paginatedResults', paginatedResults);
    return { members: paginatedResults, total };
  }

  async addUsersToGroup(groupId: string, userIds: string[]): Promise<void> {
    if (userIds.length === 0) return;

    const uniqueUserIds = Array.from(new Set(userIds));

    await this._client
      .insertInto('identity.users_groups')
      .values(
        uniqueUserIds.map(userId => ({
          userId,
          groupId,
          createdBy: 'system', // Replace with actual actor ID if available
          createdAt: new Date(),
          updatedBy: 'system', // Replace with actual actor ID if available
          updatedAt: new Date(),
        })),
      )
      .onConflict(oc => oc.columns(['userId', 'groupId']).doNothing())
      .execute();
  }

  async removeUserFromGroup(groupId: string, userId: string): Promise<void> {
    await this._client
      .deleteFrom('identity.users_groups')
      .where('groupId', '=', groupId)
      .where('userId', '=', userId)
      .execute();
  }
}
