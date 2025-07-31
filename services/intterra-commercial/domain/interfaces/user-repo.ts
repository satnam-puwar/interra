// domain/interfaces/user-repo.ts

import type { User } from '@domain/entities/user';
import type { CreateUserPayload, UpdateUserPayload } from './user-service';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IUserRepository {
  add(user: CreateUserPayload): Promise<User>;
  getById(id: UUID): Promise<User | null>;
  getByAuthId(id: string): Promise<User | null>;
  getByEmail(email: string): Promise<User | null>;
  getByUsername(username: string): Promise<User | null>;
  update(id: UUID, updates: UpdateUserPayload): Promise<User>;
  assignRole(userId: UUID, tenantId: UUID, roleId: UUID, createdBy: string): Promise<void>
  userTenantAssign(userId: UUID, tenantId: UUID, createdBy: string): Promise<void>
}
