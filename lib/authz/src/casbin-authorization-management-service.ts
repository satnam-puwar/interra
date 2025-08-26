import type { Enforcer } from 'casbin';
import type { IAuthorizationManagementService } from './authorization-service.types';

/**
 * Implementation of IAuthorizationManagementService using Casbin as the policy engine.
 *
 * This service manages user-group relationships and both fine-grained and coarse-grained
 * authorization policies by delegating to a Casbin enforcer instance.
 */
export class CasbinAuthorizationManagementService implements IAuthorizationManagementService {
  /**
   * Creates a new CasbinAuthorizationManagementService.
   *
   * @param enforcer - The Casbin enforcer instance used to manage policies and groupings.
   */
  constructor(private readonly enforcer: Enforcer) {}

  /**
   * Adds a user to a group within a specific tenant using Casbin grouping policy.
   *
   * @param userId - The unique identifier of the user to add.
   * @param tenantId - The unique identifier of the tenant.
   * @param groupName - The name of the group to add the user to.
   */
  async addUserToGroup(userId: string, tenantId: string, groupName: string): Promise<void> {
    await this.enforcer.addNamedGroupingPolicy('g', userId, groupName, tenantId);
  }

  /**
   * Removes a user from a group within a specific tenant using Casbin grouping policy.
   *
   * @param userId - The unique identifier of the user to remove.
   * @param tenantId - The unique identifier of the tenant.
   * @param groupName - The name of the group to remove the user from.
   */
  async removeUserFromGroup(userId: string, tenantId: string, groupName: string): Promise<void> {
    await this.enforcer.removeNamedGroupingPolicy('g', userId, groupName, tenantId);
  }

  /**
   * Creates a fine-grained policy for a subject on a specific resource and action within a tenant.
   *
   * @param subject - The subject (user or group) to which the policy applies.
   * @param tenantId - The unique identifier of the tenant.
   * @param resourceUri - The URI of the resource to protect.
   * @param action - The action to allow (e.g., 'read', 'write').
   */
  async createFineGrainedPolicy(
    subject: string,
    tenantId: string,
    resourceUri: string,
    action: string,
  ): Promise<void> {
    await this.enforcer.addNamedPolicy('p', subject, tenantId, resourceUri, action);
  }

  /**
   * Deletes a fine-grained policy for a subject on a specific resource and action within a tenant.
   *
   * @param subject - The subject (user or group) whose policy should be deleted.
   * @param tenantId - The unique identifier of the tenant.
   * @param resourceUri - The URI of the resource.
   * @param action - The action to remove (e.g., 'read', 'write').
   */
  async deleteFineGrainedPolicy(
    subject: string,
    tenantId: string,
    resourceUri: string,
    action: string,
  ): Promise<void> {
    await this.enforcer.removeNamedPolicy('p', subject, tenantId, resourceUri, action);
  }

  /**
   * Adds a coarse-grained policy for a role on a resource kind and action within a tenant.
   *
   * @param role - The role to which the policy applies (e.g., 'admin').
   * @param tenantId - The unique identifier of the tenant.
   * @param objKind - The kind of resource (e.g., 'document', 'project').
   * @param action - The action to allow (e.g., 'read', 'write').
   */
  async createCoarseGrainedPolicy(
    role: string,
    tenantId: string,
    objKind: string,
    action: string,
  ): Promise<void> {
    await this.enforcer.addNamedPolicy('p2', role, tenantId, objKind, action);
  }
  /**
   * Deletes a coarse-grained policy for a role on a resource kind and action within a tenant.
   *
   * @param role - The role whose policy should be deleted.
   * @param tenantId - The unique identifier of the tenant.
   * @param objKind - The kind of resource (e.g., 'document', 'project').
   * @param action - The action to remove (e.g., 'read', 'write').
   */

  async deleteCoarseGrainedPolicy(
    role: string,
    tenantId: string,
    objKind: string,
    action: string,
  ): Promise<void> {
    await this.enforcer.removeNamedPolicy('p2', role, tenantId, objKind, action);
  }
}
