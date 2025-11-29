import { sql, type Kysely, type Selectable } from 'kysely';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import { Group, type RoleInfo } from '@domain/entities/group';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { GroupMemberRecord } from '@domain/interfaces/group-repo';
import type { Principal } from '@intterra/authz';

interface GroupDataWithRoles extends Selectable<IdentityDatabase['identity.groups']> {
  roles?: RoleInfo[];
}

function reconstructGroup(groupData: GroupDataWithRoles): Group {
  return new Group(
    {
      name: groupData.name,
      description: groupData.description,
      tenantId: new UUID(groupData.tenantId),
      isActive: groupData.isActive,
      roles: groupData.roles ?? [],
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

  private async getRolesByGroupId(groupId: string): Promise<RoleInfo[]> {
    const roles = await this._client
      .selectFrom('identity.group_roles')
      .innerJoin('identity.roles', 'identity.group_roles.roleId', 'identity.roles.id')
      .where('identity.group_roles.groupId', '=', groupId)
      .select(['identity.roles.id as id', 'identity.roles.name as name', 'identity.roles.description as description'])
      .execute();

    return roles.map(role => ({
      id: new UUID(role.id),
      name: role.name,
      description: role.description,
    }));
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
      const roles = group.getRoles();

      await tx.deleteFrom('identity.group_roles').where('groupId', '=', group.id.attributes.value).execute();

      const uniqueRoleIds = Array.from(new Set(roles.map(r => r.id.attributes.value)));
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

      // Get the saved group with role information from within the transaction
      const savedRoles = await tx
        .selectFrom('identity.group_roles')
        .innerJoin('identity.roles', 'identity.group_roles.roleId', 'identity.roles.id')
        .where('identity.group_roles.groupId', '=', group.id.attributes.value)
        .select(['identity.roles.id as id', 'identity.roles.name as name', 'identity.roles.description as description'])
        .execute();

      const rolesInfo: RoleInfo[] = savedRoles.map(role => ({
        id: new UUID(role.id),
        name: role.name,
        description: role.description,
      }));

      return reconstructGroup({
        ...savedGroup,
        roles: rolesInfo,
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

    // Get role information for this group
    const roles = await this.getRolesByGroupId(group.id);

    return reconstructGroup({
      ...group,
      roles,
    });
  }

  async getById(id: UUID): Promise<Group | null> {
    const group = await this._client
      .selectFrom('identity.groups')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (!group) return null;

    // Get role information for this group
    const roles = await this.getRolesByGroupId(group.id);

    return reconstructGroup({
      ...group,
      roles,
    });
  }

  async getByTenantId(tenantId: UUID): Promise<Group[]> {
    const groups = await this._client
      .selectFrom('identity.groups')
      // use LEFT JOIN so groups without any roles are still returned
      .leftJoin('identity.group_roles', 'identity.groups.id', 'identity.group_roles.groupId')
      .leftJoin('identity.roles', 'identity.group_roles.roleId', 'identity.roles.id')
      .where('identity.groups.tenantId', '=', tenantId.attributes.value)
      .where('identity.groups.isActive', '=', true)
      .selectAll('identity.groups')
      .select(
        sql<
          Array<{ id: string; name: string; description: string | null }>
        >`coalesce(array_agg(jsonb_build_object('id', "identity"."roles"."id", 'name', "identity"."roles"."name", 'description', "identity"."roles"."description")) FILTER (WHERE "identity"."roles"."id" IS NOT NULL), ARRAY[]::jsonb[])`.as(
          'rolesJson',
        ),
      )
      .groupBy('identity.groups.id')
      .execute();

    return groups.map(group => {
      const rolesJson = (group as { rolesJson?: unknown }).rolesJson ?? [];
      const roles: RoleInfo[] = (Array.isArray(rolesJson) ? rolesJson : []).map(
        (r: { id: string; name: string; description: string | null }) => ({
          id: new UUID(r.id),
          name: r.name,
          description: r.description,
        }),
      );

      return reconstructGroup({
        ...group,
        roles,
      });
    });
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

    // Get role information for this group
    const roles = await this.getRolesByGroupId(group.id);

    return reconstructGroup({
      ...group,
      roles,
    });
  }

  async getGroupMembers(
    groupId: UUID,
    search?: string,
    page?: number,
    pageSize?: number,
  ): Promise<{ members: GroupMemberRecord[]; total: number }> {
    const safePage = Number.isFinite(page) && (page as number) > 0 ? Math.floor(page as number) : 1;
    const limit = Number.isFinite(pageSize) && (pageSize as number) > 0 ? Math.floor(pageSize as number) : 10;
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
    const totalCountResult = await baseQuery.select(({ fn }) => [fn.countAll().as('total')]).executeTakeFirst();
    const total = Number(totalCountResult?.total) || 0;

    // Get paginated results
    const members: GroupMemberRecord[] = await baseQuery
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

  async validateUsersExistAndBelongToTenant(userIds: UUID[], tenantId: UUID): Promise<string[] | boolean> {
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

  async getRoleIdsByGroupId(groupId: string): Promise<{ id: UUID; name: string; description: string | null }[]> {
    const roleMappings = await this._client
      .selectFrom('identity.group_roles')
      .innerJoin('identity.roles', 'identity.group_roles.roleId', 'identity.roles.id')
      .where('groupId', '=', groupId)
      .select(['roleId', 'identity.roles.name as name', 'identity.roles.description as description'])
      .execute();

    return roleMappings.map(mapping => {
      return {
        id: new UUID(mapping.roleId),
        name: mapping.name,
        description: mapping.description,
      };
    });
  }

  // Batch operations for bulk user creation
  async getByNames(names: string[], tenantId: UUID): Promise<Group[]> {
    if (names.length === 0) return [];

    const groups = await this._client
      .selectFrom('identity.groups')
      .where('name', 'in', names)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isActive', '=', true)
      .selectAll()
      .execute();

    // Fetch role IDs for each group
    const groupsWithRoles = await Promise.all(
      groups.map(async group => {
        const roles = await this.getRoleIdsByGroupId(group.id);
        return reconstructGroup({ ...group, roles });
      }),
    );

    return groupsWithRoles;
  }
}
