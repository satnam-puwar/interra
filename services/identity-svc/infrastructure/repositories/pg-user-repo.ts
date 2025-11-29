import type { Kysely, Selectable } from 'kysely';
import { sql } from 'kysely';
import type { IUserRepository, UserListData, UserListQueryData, UserListItems } from '@domain/interfaces/user-repo';
import { User } from '@domain/entities/user';
import type { IdentityDatabase } from '../database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Role, Group } from '@domain/entities';
import type { Status, UserSortColumn } from '@domain/interfaces/user-repo';

type PrefixedUserColumn = `identity.users.${Extract<keyof IdentityDatabase['identity.users'], string>}`;

// Helper function for reconstructing entities (INFRASTRUCTURE LAYER)
function reconstructUser(userData: Selectable<IdentityDatabase['identity.users']>): User {
  return new User(
    {
      authId: new UUID(userData.authId),
      tenantId: new UUID(userData.tenantId),
      firstName: userData.firstName,
      middleName: userData.middleName,
      lastName: userData.lastName,
      email: userData.email,
      username: userData.username,
      ...(userData.phoneNumber != null && { phoneNumber: userData.phoneNumber }),
      isActive: userData.isActive,
      emailVerified: userData.isEmailVerified,
      ...(userData.accountExpiry != null && { accountExpiry: userData.accountExpiry }),
    },
    {
      id: new UUID(userData.id),
      createdAt: userData.createdAt,
      updatedAt: userData.updatedAt,
      createdBy: new UUID(userData.createdBy),
      updatedBy: new UUID(userData.updatedBy),
      isDeleted: userData.isDeleted,
    },
  );
}

export class PgUserRepo implements IUserRepository {
  private readonly _client: Kysely<IdentityDatabase>;

  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  // Unified save method (handles both insert and update)
  async save(user: User): Promise<User> {
    // Use a single upsert (INSERT ... ON CONFLICT DO UPDATE) to merge insert/update logic
    try {
      const upserted = await this._client
        .insertInto('identity.users')
        .values({
          id: user.id.attributes.value,
          authId: user.attributes.authId.attributes.value,
          tenantId: user.attributes.tenantId.attributes.value,
          firstName: user.attributes.firstName,
          middleName: user.attributes.middleName,
          lastName: user.attributes.lastName,
          email: user.attributes.email.toLowerCase(), // Normalize to lowercase
          username: user.attributes.username.toLowerCase(), // Normalize to lowercase
          phoneNumber: user.attributes.phoneNumber,
          isActive: user.attributes.isActive,
          isEmailVerified: user.attributes.emailVerified,
          accountExpiry: user.attributes.accountExpiry ?? null,
          isDeleted: user.isDeleted,
          createdBy: user.createdBy.attributes.value,
          updatedBy: user.updatedBy.attributes.value,
        })
        .onConflict(oc =>
          oc.columns(['id']).doUpdateSet({
            firstName: user.attributes.firstName,
            middleName: user.attributes.middleName,
            lastName: user.attributes.lastName,
            email: user.attributes.email.toLowerCase(), // Normalize to lowercase
            username: user.attributes.username.toLowerCase(), // Normalize to lowercase
            phoneNumber: user.attributes.phoneNumber,
            isActive: user.attributes.isActive,
            isDeleted: user.isDeleted,
            accountExpiry: user.attributes.accountExpiry,
            isEmailVerified: user.attributes.emailVerified,
            // preserve original createdBy, only update updatedBy/updatedAt on conflict
            updatedBy: user.updatedBy.attributes.value,
            updatedAt: new Date(),
          }),
        )
        .returningAll()
        .executeTakeFirstOrThrow();

      // Persist related many-to-many relations
      if (Object.keys(user).length > 0) {
        await this.saveUserRoles(user);
        await this.saveUserGroups(user);
        await this.defaultNotificationPreferences(user);
      }

      return this.reconstructUserData(upserted);
    } catch (error) {
      throw new Error(`Failed to save user: ${(error as Error).message}`);
    }
  }

  private async saveUserRoles(user: User): Promise<void> {
    const userId = user.id.attributes.value;

    // Get current roles from database
    const existingRoles = await this._client
      .selectFrom('identity.user_roles')
      .select(['roleId'])
      .where('userId', '=', userId)
      .where('isActive', '=', true)
      .execute();

    const existingRoleIds = existingRoles.map(r => r.roleId);
    const newRoleIds = user.roles.map(r => r.id.attributes.value);

    // Remove roles that are no longer assigned
    const rolesToRemove = existingRoleIds.filter(roleId => !newRoleIds.includes(roleId));
    if (rolesToRemove.length > 0) {
      await this._client
        .updateTable('identity.user_roles')
        .set({ isActive: false, updatedAt: new Date() })
        .where('userId', '=', userId)
        .where('roleId', 'in', rolesToRemove)
        .execute();
    }

    // Add new roles
    const rolesToAdd = newRoleIds.filter(roleId => !existingRoleIds.includes(roleId));
    if (rolesToAdd.length > 0) {
      const userRoleValues = rolesToAdd.map(roleId => ({
        userId: userId,
        roleId: roleId,
        isActive: true,
        createdBy: user.createdBy.attributes.value,
        updatedBy: user.updatedBy.attributes.value,
      }));

      await this._client
        .insertInto('identity.user_roles')
        .values(userRoleValues)
        .onConflict(oc =>
          oc.columns(['userId', 'roleId']).doUpdateSet({
            isActive: true,
            updatedAt: new Date(),
          }),
        )
        .execute();
    }
  }

  private async saveUserGroups(user: User): Promise<void> {
    const userId = user.id.attributes.value;

    // Get current groups from database
    const existingGroups = await this._client
      .selectFrom('identity.users_groups')
      .select(['groupId'])
      .where('userId', '=', userId)
      .where('isActive', '=', true)
      .execute();

    const existingGroupIds = existingGroups.map(g => g.groupId);
    const newGroupIds = user.groups.map(g => g.id.attributes.value);

    // Remove groups that are no longer assigned
    const groupsToRemove = existingGroupIds.filter(groupId => !newGroupIds.includes(groupId));
    if (groupsToRemove.length > 0) {
      await this._client
        .updateTable('identity.users_groups')
        .set({ isActive: false, updatedAt: new Date() })
        .where('userId', '=', userId)
        .where('groupId', 'in', groupsToRemove)
        .execute();
    }

    // Add new groups
    const groupsToAdd = newGroupIds.filter(groupId => !existingGroupIds.includes(groupId));
    if (groupsToAdd.length > 0) {
      const userGroupValues = groupsToAdd.map(groupId => ({
        userId: userId,
        groupId: groupId,
        isActive: true,
        createdBy: user.createdBy.attributes.value,
        updatedBy: user.updatedBy.attributes.value,
      }));

      await this._client
        .insertInto('identity.users_groups')
        .values(userGroupValues)
        .onConflict(oc =>
          oc.columns(['userId', 'groupId']).doUpdateSet({
            isActive: true,
            updatedAt: new Date(),
          }),
        )
        .execute();
    }
  }

  async getById(id: UUID): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    return user ? this.reconstructUserData(user) : null;
  }

  async getByAuthId(id: UUID): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('authId', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    return user ? reconstructUser(user) : null;
  }

  async getByEmail(email: string): Promise<User | null> {
    // Normalize email to lowercase to match LOWER() index in database
    const normalizedEmail = email.toLowerCase();

    const user = await this._client
      .selectFrom('identity.users')
      .where('email', '=', normalizedEmail)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    return user ? reconstructUser(user) : null;
  }

  async getByUsername(username: string): Promise<User | null> {
    // Normalize username to lowercase to match LOWER() index in database
    const normalizedUsername = username.toLowerCase();

    const user = await this._client
      .selectFrom('identity.users')
      .where('username', '=', normalizedUsername)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    return user ? reconstructUser(user) : null;
  }

  async delete(id: UUID): Promise<void> {
    await this._client.deleteFrom('identity.users').where('id', '=', id.attributes.value).execute();
  }

  private async reconstructUserData(
    userData: Selectable<IdentityDatabase['identity.users']>,
    trx?: Kysely<IdentityDatabase>,
  ): Promise<User> {
    const client = trx ?? this._client;

    const userRoles = await client
      .selectFrom('identity.user_roles')
      .innerJoin('identity.roles', 'identity.user_roles.roleId', 'identity.roles.id')
      .select([
        'identity.roles.id',
        'identity.roles.name',
        'identity.roles.description',
        'identity.roles.moduleId',
        'identity.roles.createdAt',
        'identity.roles.updatedAt',
        'identity.roles.createdBy',
        'identity.roles.updatedBy',
      ])
      .where('identity.user_roles.userId', '=', userData.id)
      .where('identity.user_roles.isActive', '=', true)
      .execute();

    const userGroups = await client
      .selectFrom('identity.users_groups')
      .innerJoin('identity.groups', 'identity.users_groups.groupId', 'identity.groups.id')
      .select([
        'identity.groups.id',
        'identity.groups.name',
        'identity.groups.description',
        'identity.groups.tenantId',
        'identity.groups.isActive',
        'identity.groups.createdAt',
        'identity.groups.updatedAt',
        'identity.groups.createdBy',
        'identity.groups.updatedBy',
      ])
      .where('identity.users_groups.userId', '=', userData.id)
      .where('identity.users_groups.isActive', '=', true)
      .execute();

    const roles = userRoles.map(
      role =>
        new Role(
          {
            name: role.name,
            description: role.description,
            moduleId: new UUID(role.moduleId),
            isActive: true,
          },
          {
            id: new UUID(role.id),
            createdAt: role.createdAt,
            updatedAt: role.updatedAt,
            createdBy: new UUID(role.createdBy),
            updatedBy: new UUID(role.updatedBy),
          },
        ),
    );

    const groups = userGroups.map(
      group =>
        new Group(
          {
            name: group.name,
            description: group.description,
            tenantId: new UUID(group.tenantId),
            isActive: group.isActive,
          },
          {
            id: new UUID(group.id),
            createdAt: group.createdAt,
            updatedAt: group.updatedAt,
            createdBy: new UUID(group.createdBy),
            updatedBy: new UUID(group.updatedBy),
          },
        ),
    );

    const user = new User(
      {
        authId: new UUID(userData.authId),
        tenantId: new UUID(userData.tenantId),
        firstName: userData.firstName,
        middleName: userData.middleName,
        lastName: userData.lastName,
        email: userData.email,
        username: userData.username,
        ...(userData.phoneNumber != null && { phoneNumber: userData.phoneNumber }),
        isActive: userData.isActive,
        emailVerified: userData.isEmailVerified,
        // isDeleted: userData.isDeleted,
      },
      {
        id: new UUID(userData.id),
        createdAt: userData.createdAt,
        updatedAt: userData.updatedAt,
        createdBy: new UUID(userData.createdBy),
        updatedBy: new UUID(userData.updatedBy),
        isDeleted: userData.isDeleted,
      },
    );

    user.setRoles(roles);
    user.setGroups(groups);

    return user;
  }

  async getUsers(query: UserListQueryData): Promise<UserListData> {
    const { tenantId, filters = {}, sort, pagination = { page: 1, limit: 20 } } = query;
    const offset = (pagination.page - 1) * pagination.limit;

    // Build the base query
    let baseQuery = this._client
      .selectFrom('identity.users')
      .where('identity.users.tenantId', '=', tenantId.attributes.value);

    // Apply filters
    if (filters.status && filters.status.length > 0) {
      const statusConditions = filters.status.map(status => {
        switch (status) {
          case 'active':
            return ['identity.users.isActive', '=', true] as const;
          case 'disabled':
          case 'suspended':
            return ['identity.users.isActive', '=', false] as const;
          default:
            return ['identity.users.isActive', '=', true] as const;
        }
      });

      if (statusConditions.length === 1) {
        baseQuery = baseQuery.where(statusConditions[0][0], statusConditions[0][1], statusConditions[0][2]);
      } else {
        baseQuery = baseQuery.where(eb => {
          const condition = eb.or(statusConditions.map(([col, op, val]) => eb(col, op, val)));
          return condition;
        });
      }
    }

    // Apply role filters
    if (filters.roleIds && filters.roleIds.length > 0) {
      baseQuery = baseQuery.where(eb =>
        eb.exists(
          eb
            .selectFrom('identity.user_roles')
            .select('identity.user_roles.userId')
            .where('identity.user_roles.userId', '=', eb.ref('identity.users.id'))
            .where('identity.user_roles.roleId', 'in', filters.roleIds!)
            .where('identity.user_roles.isActive', '=', true),
        ),
      );
    }

    // Apply group filters
    if (filters.groupIds && filters.groupIds.length > 0) {
      baseQuery = baseQuery.where(eb =>
        eb.exists(
          eb
            .selectFrom('identity.users_groups')
            .select('identity.users_groups.userId')
            .where('identity.users_groups.userId', '=', eb.ref('identity.users.id'))
            .where('identity.users_groups.groupId', 'in', filters.groupIds!)
            .where('identity.users_groups.isActive', '=', true),
        ),
      );
    }

    // Apply notInGroup filter. Fetch users NOT in the specified group ID
    if (filters.notInGroup !== undefined && filters.notInGroup !== null) {
      baseQuery = baseQuery.where(
        eb =>
          sql<boolean>`not exists (
          select 1
          from identity.users_groups
          where identity.users_groups.user_id = ${eb.ref('identity.users.id')}
            and identity.users_groups.group_id = ${filters.notInGroup!}
            and identity.users_groups.is_active = true
        )`,
      );
    }

    // Apply search filter
    const searchText = filters.search?.trim();
    if (searchText !== undefined && searchText !== null && searchText.length > 0) {
      const searchTerm = `%${searchText}%`;
      baseQuery = baseQuery.where(eb =>
        eb.or([
          eb('identity.users.username', 'ilike', searchTerm),
          eb('identity.users.firstName', 'ilike', searchTerm),
          eb('identity.users.lastName', 'ilike', searchTerm),
          eb('identity.users.email', 'ilike', searchTerm),
          sql<boolean>`(identity.users.first_name || ' ' || identity.users.last_name) ilike ${searchTerm}`,
        ]),
      );
    }

    baseQuery = baseQuery.where('isDeleted', '=', false);

    // Get total count
    const totalResult = await baseQuery.select(({ fn }) => [fn.countAll().as('total')]).executeTakeFirst();

    const total = Number(totalResult?.total ?? 0);

    // Apply sorting
    if (sort) {
      const sortColumn = PgUserRepo.mapSortField(sort.field);
      baseQuery = baseQuery.orderBy(sortColumn, sort.direction);
    } else {
      // Default sort by username
      baseQuery = baseQuery.orderBy('identity.users.username', 'asc');
    }

    // Apply pagination and select fields
    const users = await baseQuery
      .select([
        'identity.users.id',
        'identity.users.username',
        'identity.users.firstName',
        'identity.users.lastName',
        'identity.users.email',
        'identity.users.phoneNumber',
        'identity.users.isActive',
        'identity.users.createdAt',
        'identity.users.updatedAt',
      ])
      .limit(pagination.limit)
      .offset(offset)
      .execute();

    // Fetch roles and groups for each user
    const userListItems: UserListItems[] = await Promise.all(
      users.map(async user => {
        const [roles, groups] = await Promise.all([this.getUserRolesWithSource(user.id), this.getUserGroups(user.id)]);

        return {
          id: user.id,
          username: user.username,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          ...(user.phoneNumber != null && { phoneNumber: user.phoneNumber }),
          status: PgUserRepo.mapUserStatus(user.isActive),
          isActive: user.isActive,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
          roles,
          groups,
        };
      }),
    );

    return {
      users: userListItems,
      pagination: {
        total,
        page: pagination.page,
        limit: pagination.limit,
      },
    };
  }

  private static mapSortField(field: UserSortColumn): PrefixedUserColumn {
    const fieldMap: Record<UserSortColumn, PrefixedUserColumn> = {
      username: 'identity.users.username',
      firstName: 'identity.users.firstName',
      lastName: 'identity.users.lastName',
      email: 'identity.users.email',
      phoneNumber: 'identity.users.phoneNumber',
      createdAt: 'identity.users.createdAt',
      updatedAt: 'identity.users.updatedAt',
      isActive: 'identity.users.isActive',
    };

    return fieldMap[field];
  }

  private static mapUserStatus(isActive: boolean): Status {
    return isActive ? 'active' : 'disabled';
  }

  private async getUserRolesWithSource(
    userId: string,
  ): Promise<Array<{ id: string; name: string; description: string | null; source: 'direct' }>> {
    // Get direct roles
    const directRoles = await this._client
      .selectFrom('identity.user_roles')
      .innerJoin('identity.roles', 'identity.user_roles.roleId', 'identity.roles.id')
      .select(['identity.roles.id', 'identity.roles.name', 'identity.roles.description'])
      .where('identity.user_roles.userId', '=', userId)
      .where('identity.user_roles.isActive', '=', true)
      .execute();

    // TODO: Get roles inherited from groups when group-role relationships are implemented
    // For now, only return direct roles
    const roles = directRoles.map(role => ({
      id: role.id,
      name: role.name,
      description: role.description,
      source: 'direct' as const,
    }));

    return roles;
  }

  private async getUserGroups(
    userId: string,
  ): Promise<Array<{ id: string; name: string; description: string | null }>> {
    return await this._client
      .selectFrom('identity.users_groups')
      .innerJoin('identity.groups', 'identity.users_groups.groupId', 'identity.groups.id')
      .select(['identity.groups.id', 'identity.groups.name', 'identity.groups.description'])
      .where('identity.users_groups.userId', '=', userId)
      .where('identity.users_groups.isActive', '=', true)
      .execute();
  }

  // Batch operations for bulk user creation
  async getByEmails(emails: string[], tenantId: UUID): Promise<User[]> {
    if (emails.length === 0) return [];

    // Normalize emails to lowercase to match LOWER() index in database
    const normalizedEmails = emails.map(email => email.toLowerCase());

    const users = await this._client
      .selectFrom('identity.users')
      .where('email', 'in', normalizedEmails)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .selectAll()
      .execute();

    return users.map(user => reconstructUser(user));
  }

  async getByUsernames(usernames: string[], tenantId: UUID): Promise<User[]> {
    if (usernames.length === 0) return [];

    const normalizedUsernames = usernames.map(username => username.toLowerCase());

    const users = await this._client
      .selectFrom('identity.users')
      .where('username', 'in', normalizedUsernames)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .selectAll()
      .execute();

    return users.map(user => reconstructUser(user));
  }

  private async defaultNotificationPreferences(user: User): Promise<void> {
    const userId = user.id.attributes.value;
    // Insert global prefs with defaults if missing
    await this._client
      .insertInto('identity.user_notification_global_prefs')
      .values({
        userId,
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .onConflict(oc => oc.columns(['userId']).doNothing())
      .execute();

    // Insert per-category prefs for all active categories user lacks
    const now = new Date();
    await this._client
      .insertInto('identity.user_notification_category_prefs')
      .columns(['userId', 'categoryId', 'emailOverride', 'smsOverride', 'inAppOverride', 'createdAt', 'updatedAt'])
      .expression(eb =>
        eb
          .selectFrom('identity.notification_categories as c')
          .select([
            sql`${userId}`.as('userId'),
            'c.id as categoryId',
            sql`false`.as('emailOverride'),
            sql`false`.as('smsOverride'),
            sql`false`.as('inAppOverride'),
            sql`${now}`.as('createdAt'),
            sql`${now}`.as('updatedAt'),
          ])
          .where('c.isActive', '=', true)
          .where(eb2 =>
            eb2.not(
              eb2.exists(
                eb2
                  .selectFrom('identity.user_notification_category_prefs as p')
                  .select('p.categoryId')
                  .whereRef('p.categoryId', '=', 'c.id')
                  .where('p.userId', '=', userId),
              ),
            ),
          ),
      )
      .onConflict(oc => oc.columns(['userId', 'categoryId']).doNothing())
      .execute();
  }

  async getUsersByIds(userIds: UUID[], tenantId: UUID): Promise<User[]> {
    const ids = userIds.map(id => id.attributes.value);
    const users = await this._client
      .selectFrom('identity.users')
      .where('identity.users.tenantId', '=', tenantId.attributes.value)
      .where('identity.users.id', 'in', ids)
      .where('identity.users.isDeleted', '=', false)
      .selectAll()
      .execute();

    return Promise.all(users.map(async userData => this.reconstructUserData(userData)));
  }

  /**
   * Log password reset request for audit purposes
   * This is called after attempting to send password reset email
   */
  async savePasswordResetRequest(userId: UUID, initiatedBy: UUID, status: 'success' | 'failed'): Promise<void> {
    try {
      await this._client
        .insertInto('identity.password_reset_requests')
        .values({
          userId: userId.attributes.value,
          initiatedBy: initiatedBy.attributes.value,
          createdBy: initiatedBy.attributes.value,
          updatedBy: initiatedBy.attributes.value,
          status,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .execute();
    } catch (error) {
      console.error('Failed to submit password reset request:', error);
      throw new Error('Failed to log password reset request');
    }
  }

  async assignRolesToUser(userId: UUID, roleIds: UUID[]): Promise<void> {
    if (roleIds.length === 0) return;
    // Insert roles into user_roles table
    await this._client
      .insertInto('identity.user_roles')
      .values(
        roleIds.map(roleId => ({
          userId: userId.attributes.value,
          roleId: roleId.attributes.value,
          isActive: true,
          createdBy: userId.attributes.value,
          createdAt: new Date(),
          updatedBy: userId.attributes.value,
          updatedAt: new Date(),
        })),
      )
      .onConflict(oc =>
        oc.columns(['userId', 'roleId']).doUpdateSet({
          isActive: true,
          updatedAt: new Date(),
        }),
      )
      .execute();
  }

  async assignGroupsToUser(userId: UUID, groupIds: UUID[]): Promise<void> {
    if (groupIds.length === 0) return;
    // Insert groups into users_groups table
    await this._client
      .insertInto('identity.users_groups')
      .values(
        groupIds.map(groupId => ({
          userId: userId.attributes.value,
          groupId: groupId.attributes.value,
          isActive: true,
          createdBy: userId.attributes.value,
          createdAt: new Date(),
          updatedBy: userId.attributes.value,
          updatedAt: new Date(),
        })),
      )
      .onConflict(oc =>
        oc.columns(['userId', 'groupId']).doUpdateSet({
          isActive: true,
          updatedAt: new Date(),
        }),
      )
      .execute();
  }
}
