// domain/interfaces/user-repo.ts

import type { User, UserAttributes } from '@domain/entities/user';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IUserRepository {
  add(user: UserAttributes): Promise<User>;
  getById(id: UUID): Promise<User | null>;
  getByAuthId(id: UUID): Promise<User | null>;
  getByEmail(email: string): Promise<User | null>;
  getByUsername(username: string): Promise<User | null>;
  update(id: UUID, updates: Partial<UserAttributes>): Promise<User>;
  assignRole(userId: UUID, tenantId: UUID, roleId: UUID, createdBy: string): Promise<void>
  userTenantAssign(userId: UUID, tenantId: UUID, createdBy: string): Promise<void>
}
