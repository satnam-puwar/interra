import type { IntterraUserAttributes, IntterraUser } from "@domain/entities";

export interface IntterraUserRepository {

  // Add a new user; userId and active will be generated internally
  add(user: Omit<IntterraUserAttributes, 'userId' | 'active'>): Promise<IntterraUser>;

  // Find a user by their unique userId
  getById(userId: string): Promise<IntterraUser | null>;

  // Find a user by their FusionAuth user ID (unique identifier from FusionAuth)
  getByFusionAuthUserId(fusionAuthUserId: string): Promise<IntterraUser | null>;

  // Find a user by their email address
  getByEmail(email: string): Promise<IntterraUser | null>;

  // Update user fields partially by userId
  updateByUserId(userId: string, user: Partial<IntterraUserAttributes>): Promise<IntterraUser>;

  // Deactivate a user (soft delete)
  deactivateUser(userId: string): Promise<void>;

  // Activate a user
  activateUser(userId: string): Promise<void>;

  userRoleAssign(userId: string | null, adminId: string | null, tenantId:string,
    roleId:string, assignedBy:string): Promise <void>
}
