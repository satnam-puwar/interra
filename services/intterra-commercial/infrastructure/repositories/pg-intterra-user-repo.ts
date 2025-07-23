import type { Kysely } from 'kysely';

import type { IntterraUserRepository } from '@domain/interfaces/intterra-user-repo';
import type { IntterraUserAttributes } from '@domain/entities/intterra-user';
import { IntterraUser } from '@domain/entities/intterra-user';
import type { IntterraCommercialDB } from '../database/database';
import { NotFoundError } from '../../../../lib/errors';

export class PgIntterraUserRepo implements IntterraUserRepository {
  private readonly _client: Kysely<IntterraCommercialDB>;

  constructor(client: Kysely<IntterraCommercialDB>) {
    this._client = client;
  }

  async add(attrs: Omit<IntterraUserAttributes, 'userId' | 'active'>): Promise<IntterraUser> {
    const insertedUser = await this._client
      .insertInto('intterra_user')
      .values({
        fusionAuthUserId: attrs.fusionAuthUserId,
        primaryTenantId: attrs.primaryTenantId,
        email: attrs.email,
        firstName: attrs.firstName,
        lastName: attrs.lastName,
        userType: attrs.userType,
        title: attrs.title,
        agency: attrs.agency,
        primaryPhone: attrs.primaryPhone,
        secondaryPhone: attrs.secondaryPhone,
        skills: attrs.skills,
        active: true, // new users are active by default
        isGuest: attrs.isGuest,
        guestExpiry: attrs.guestExpiry,
        communicationPreferences: attrs.communicationPreferences,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return PgIntterraUserRepo.mapToEntity(insertedUser);
  }

  async getById(userId: string): Promise<IntterraUser> {
    const user = await this._client
      .selectFrom('intterra_user')
      .selectAll()
      .where('userId', '=', userId)
      .executeTakeFirst();

    if (!user) {
      throw new NotFoundError(`User with ID ${userId} not found`);
    }

    return PgIntterraUserRepo.mapToEntity(user);
  }

  async getByFusionAuthUserId(fusionAuthUserId: string): Promise<IntterraUser | null> {
    const user = await this._client
      .selectFrom('intterra_user')
      .selectAll()
      .where('fusionAuthUserId', '=', fusionAuthUserId)
      .executeTakeFirst();

    return user ? PgIntterraUserRepo.mapToEntity(user) : null;
  }

  async getByEmail(email: string): Promise<IntterraUser | null> {
    const user = await this._client
      .selectFrom('intterra_user')
      .selectAll()
      .where('email', '=', email)
      .executeTakeFirst();

    return user ? PgIntterraUserRepo.mapToEntity(user) : null;
  }

  async updateByUserId(userId: string, updates: Partial<IntterraUserAttributes>): Promise<IntterraUser> {
    const updated = await this._client
      .updateTable('intterra_user')
      .set({
        ...(updates.fusionAuthUserId !== undefined && { fusionAuthUserId: updates.fusionAuthUserId }),
        ...(updates.primaryTenantId !== undefined && { primaryTenantId: updates.primaryTenantId }),
        ...(updates.email !== undefined && { email: updates.email }),
        ...(updates.firstName !== undefined && { firstName: updates.firstName }),
        ...(updates.lastName !== undefined && { lastName: updates.lastName }),
        ...(updates.userType !== undefined && { userType: updates.userType }),
        ...(updates.title !== undefined && { title: updates.title }),
        ...(updates.agency !== undefined && { agency: updates.agency }),
        ...(updates.primaryPhone !== undefined && { primaryPhone: updates.primaryPhone }),
        ...(updates.secondaryPhone !== undefined && { secondaryPhone: updates.secondaryPhone }),
        ...(updates.skills !== undefined && { skills: updates.skills }),
        ...(updates.active !== undefined && { active: updates.active }),
        ...(updates.isGuest !== undefined && { isGuest: updates.isGuest }),
        ...(updates.guestExpiry !== undefined && { guestExpiry: updates.guestExpiry }),
        ...(updates.communicationPreferences !== undefined
          && { communicationPreferences: updates.communicationPreferences }),
        updatedAt: new Date(),
      })
      .where('userId', '=', userId)
      .returningAll()
      .executeTakeFirstOrThrow()
      .catch((err: unknown) => {
        if (err instanceof Error && err.message === 'no result') {
          throw new NotFoundError(`User with ID ${userId} not found`);
        }
        throw new Error('Failed to update user', { cause: err });
      });

    return PgIntterraUserRepo.mapToEntity(updated);
  }

  async deactivateUser(userId: string): Promise<void> {
    await this._client
      .updateTable('intterra_user')
      .set({ active: false, updatedAt: new Date() })
      .where('userId', '=', userId)
      .executeTakeFirstOrThrow()
      .catch(() => {
        throw new NotFoundError(`User with ID ${userId} not found`);
      });
  }

  async activateUser(userId: string): Promise<void> {
    await this._client
      .updateTable('intterra_user')
      .set({ active: true, updatedAt: new Date() })
      .where('userId', '=', userId)
      .executeTakeFirstOrThrow()
      .catch(() => {
        throw new NotFoundError(`User with ID ${userId} not found`);
      });
  }

  async userRoleAssign(userId: string | null, adminId: string | null, tenantId:string,
    roleId:string, assignedBy:string): Promise<void> {
    await this._client
      .insertInto('user_role_assignment')
      .values({
        userId,
        adminId,
        tenantId,
        roleId,
        assignedBy,
        assignmentContext: 'PRIMARY_TENANT', // Default value from AssignmentContextEnum
      })
      .execute()
      .catch(() => {
        throw new NotFoundError(`User with ID ${userId} not found`);
      });
  }

  private static mapToEntity(row: any): IntterraUser {
    return new IntterraUser({
      userId: row.userId,
      fusionAuthUserId: row.fusionAuthUserId,
      primaryTenantId: row.primaryTenantId,
      email: row.email,
      firstName: row.firstName,
      lastName: row.lastName,
      userType: row.userType,
      title: row.title,
      agency: row.agency,
      primaryPhone: row.primaryPhone,
      secondaryPhone: row.secondaryPhone,
      skills: row.skills,
      active: row.active,
      isGuest: row.isGuest,
      guestExpiry: row.guestExpiry,
      communicationPreferences: row.communicationPreferences,
    });
  }
}
