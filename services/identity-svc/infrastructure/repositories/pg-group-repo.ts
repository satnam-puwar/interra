import { sql, type Kysely, type Selectable } from 'kysely';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import { Group } from '@domain/entities/group';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { GroupMemberDto } from '@app/dtos/group';
import type { Principal } from '@intterra/authz';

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

  async getGroupByIdAndTenant(groupId: UUID, tenantId: UUID): Promise<Group | null> {
    const group = await this._client
      .selectFrom('identity.groups')
      .where('id', '=', groupId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isActive', '=', true)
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

  async getGroupMembers(
    groupId: UUID,
    search?: string,
    page?: number,
    pageSize?: number,
  ): Promise<{ members: GroupMemberDto[]; total: number }> {
    const safePage = Number.isFinite(page) && (page as number) > 0 ? Math.floor(page as number) : 1;
    const limit =
      Number.isFinite(pageSize) && (pageSize as number) > 0 ? Math.floor(pageSize as number) : 10;
    const offset = (safePage - 1) * limit;

    // Build base query
    let baseQuery = this._client
      .selectFrom('identity.users_groups as ug')
      .innerJoin('identity.users as u', 'ug.userId', 'u.id')
      .where('ug.groupId', '=', groupId.attributes.value);

    // Apply search filter if provided
    if (search !== null && search !== undefined && search.trim() !== '') {
      const term = search.trim();
      const likeSearch = `%${term}%`;
      baseQuery = baseQuery.where(q =>
        q.or([
          q('u.username', 'ilike', likeSearch),
          q('u.firstName', 'ilike', likeSearch),
          q('u.lastName', 'ilike', likeSearch),
          q('u.email', 'ilike', likeSearch),
        ]),
      );
    }

    // Get total count
    const totalCountResult = await baseQuery
      .select(({ fn }) => [fn.countAll().as('total')])
      .executeTakeFirst();
    const total = Number(totalCountResult?.total) || 0;

    // Get paginated results
    const members = await baseQuery
      .select([
        'u.id as id',
        'u.username as username',
        'u.firstName as firstName',
        'u.lastName as lastName',
        'u.email as email',
        'u.createdAt as createdAt',
        'u.updatedAt as updatedAt',
        'u.isActive as isActive',
        'u.createdBy as createdBy',
        'u.updatedBy as updatedBy',
      ])
      .orderBy('ug.createdAt', 'asc')
      .limit(limit)
      .offset(offset)
      .execute();

    return { members, total };
  }

  async validateUsersExistAndBelongToTenant(
    userIds: UUID[],
    tenantId: UUID,
  ): Promise<string[] | boolean> {
    const users = await this._client
      .selectFrom('identity.users')
      .where(
        'id',
        'in',
        userIds.map(id => id.attributes.value),
      )
      .select(['id', 'tenantId'])
      .execute();

    const validUserIds = users.filter(u => u.tenantId === tenantId.attributes.value).map(u => u.id);

    if (validUserIds.length !== userIds.length) {
      return false;
    }

    return validUserIds;
  }

  async addUsersToGroup(principal: Principal, group: Group, userIds: UUID[]): Promise<void> {
    if (userIds.length === 0) return;
    // Insert users into users_groups table
    await this._client
      .insertInto('identity.users_groups')
      .values(
        userIds.map(userId => ({
          userId: userId.attributes.value,
          groupId: group.id.attributes.value,
          createdBy: principal.userId.attributes.value,
          createdAt: new Date(),
          updatedBy: principal.userId.attributes.value,
          updatedAt: new Date(),
        })),
      )
      .onConflict(oc => oc.columns(['userId', 'groupId']).doNothing())
      .execute();
  }

  async isUserMemberOfGroup(groupId: UUID, userId: UUID): Promise<boolean> {
    const userGroupMap = await this._client
      .selectFrom('identity.users_groups')
      .where('groupId', '=', groupId.attributes.value)
      .where('userId', '=', userId.attributes.value)
      .select(['userId', 'groupId'])
      .executeTakeFirst();

    return !!userGroupMap;
  }

  async removeUserFromGroup(groupId: UUID, userId: UUID): Promise<void> {
    // Proceed to delete the user from the group
    await this._client
      .deleteFrom('identity.users_groups')
      .where('groupId', '=', groupId.attributes.value)
      .where('userId', '=', userId.attributes.value)
      .execute();
  }

  // async getNonGroupMembers(
  //   groupId: UUID,
  //   userId: UUID,
  //   tenantId: UUID,
  //   search?: string,
  //   page?: number,
  //   pageSize?: number,
  // ): Promise<{ members: GroupMemberDto[]; total: number }> {
  //   const safePage = Number.isFinite(page) && (page as number) > 0 ? Math.floor(page as number) : 1;
  //   const limit =
  //     Number.isFinite(pageSize) && (pageSize as number) > 0 ? Math.floor(pageSize as number) : 10;
  //   const offset = (safePage - 1) * limit;

  //   // Build subquery to get all user IDs in the given group
  //   const groupMemberIds = this._client
  //     .selectFrom('identity.users_groups')
  //     .select('userId')
  //     .where('groupId', '=', groupId.attributes.value);

  //   // Build the base query for users NOT in the group
  //   let baseQuery = this._client
  //     .selectFrom('identity.users as u')
  //     .where('u.id', 'not in', groupMemberIds)
  //     .where('u.tenantId', '=', tenantId.attributes.value)
  //     .where('u.id', '!=', userId.attributes.value); // Excluding the user manager

  //   // Apply search filter if provided
  //   if (search !== null && search !== undefined && search.trim() !== '') {
  //     const term = search.trim();
  //     const likeSearch = `%${term}%`;
  //     baseQuery = baseQuery.where(q =>
  //       q.or([
  //         q('u.username', 'ilike', likeSearch),
  //         q('u.firstName', 'ilike', likeSearch),
  //         q('u.lastName', 'ilike', likeSearch),
  //         q('u.email', 'ilike', likeSearch),
  //       ]),
  //     );
  //   }

  //   // Get total count of non-members
  //   const totalCountResult = await baseQuery
  //     .select(({ fn }) => [fn.countAll().as('total')])
  //     .executeTakeFirst();
  //   const total = Number(totalCountResult?.total) || 0;

  //   // Get paginated results of non-members
  //   const members = await baseQuery
  //     .select([
  //       'u.id as id',
  //       'u.username as username',
  //       'u.firstName as firstName',
  //       'u.lastName as lastName',
  //       'u.email as email',
  //       'u.createdAt as createdAt',
  //       'u.updatedAt as updatedAt',
  //       'u.isActive as isActive',
  //       'u.createdBy as createdBy',
  //       'u.updatedBy as updatedBy',
  //     ])
  //     .orderBy('u.createdAt', 'asc') // Note: Ordering by 'u.createdAt' since 'ug' is not in the query
  //     .limit(limit)
  //     .offset(offset)
  //     .execute();

  //   return { members, total };
  // }
}
