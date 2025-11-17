import { Group } from '@domain/entities';
import type { Role } from '@domain/entities/role';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { GroupPayload, GroupUpdatePayload, IGroupService } from '@domain/interfaces/group-service';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { BadValueError, NotFoundError, UnauthorizedError, UniqueConstraintViolationError } from '@intterra/errors';
import type { GroupMembersDTO } from '../dtos/group';
import { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from 'service-name';
import type { IUserRepository } from '@domain/interfaces';
import { type IEventLogPublisher, logEvent } from '@intterra/event-log';
import type { IRoleRepository } from '@domain/interfaces/role-repo';

type GroupCreatedEvent = {
  groupId: string;
  name: string;
  tenantId: string;
  description?: string | null;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
};

export class GroupService implements IGroupService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly groupRepo: IGroupRepository,
    private readonly userRepo: IUserRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly eventLogPublisher: IEventLogPublisher,
  ) {}

  async createGroup(payload: GroupPayload, principal: Principal): Promise<Group> {
    const { userId } = principal;
    await this.authz.enforceOrThrow(principal, 'group:create', {
      kind: 'group',
      name: payload.name,
      tenant: payload.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${payload.tenantId.attributes.value}/group`,
    });

    const existingGroup = await this.groupRepo.getByName(payload.name, payload.tenantId);
    if (existingGroup) {
      throw new UniqueConstraintViolationError(
        `Group with name ${payload.name} already exists in tenant ${payload.tenantId.attributes.value}`,
      );
    }

    const group = Group.create(
      {
        name: payload.name,
        description: payload.description ?? null,
        tenantId: payload.tenantId,
        isActive: true,
      },
      userId,
      userId,
    );

    // save group
    const savedGroup = await this.groupRepo.save(group);

    // publish event
    await logEvent({
      publisher: this.eventLogPublisher,
      ctx: {
        service: SERVICE_NAME,
        userId: principal.userId,
        tenantId: group.attributes.tenantId,
        occurredAt: savedGroup.createdAt.toISOString(),
      },
      eventType: 'group.created',
      eventData: <GroupCreatedEvent>{
        groupId: savedGroup.id.attributes.value,
        name: savedGroup.attributes.name,
        tenantId: savedGroup.attributes.tenantId.attributes.value,
        description: savedGroup.attributes.description ?? null,
        isActive: savedGroup.attributes.isActive,
        createdBy: savedGroup.createdBy.attributes.value,
        createdAt: savedGroup.createdAt.toISOString(),
      },
    });

    return savedGroup;
  }

  async deleteGroup(id: UUID, principal: Principal): Promise<Group> {
    const group = await this.groupRepo.getById(id);
    if (!group) {
      throw new NotFoundError(`Group with id ${id.attributes.value} not found`);
    }

    if (!group.attributes.isActive) {
      throw new Error(`Group with id ${id.attributes.value} is already inactive`);
    }

    const groupId = group.id.attributes.value;
    await this.authz.enforceOrThrow(principal, 'group:delete', {
      kind: 'group',
      tenant: group.attributes.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${group.attributes.tenantId.attributes.value}/group/${groupId}`,
    });

    group.deactivate(principal.userId);
    return await this.groupRepo.save(group);
  }

  async getGroupsByTenantId(tenantId: UUID, _principal: Principal): Promise<Group[]> {
    return await this.groupRepo.getByTenantId(tenantId);
  }

  async getGroupById(id: UUID, principal: Principal): Promise<Group | null> {
    const group = await this.groupRepo.getById(id);

    if (!group) {
      return null;
    }

    const groupId = group.id.attributes.value;
    await this.authz.enforceOrThrow(principal, 'group:read', {
      kind: 'group',
      tenant: group.attributes.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${group.attributes.tenantId.attributes.value}/group/${groupId}`,
    });

    return group;
  }

  async updateGroup(id: UUID, payload: GroupUpdatePayload, principal: Principal): Promise<Group> {
    const { userId } = principal;
    const group = await this.groupRepo.getById(id);
    if (!group) {
      throw new NotFoundError(`Group with id ${id.attributes.value} not found`);
    }

    const groupId = group.id.attributes.value;
    await this.authz.enforceOrThrow(principal, 'group:update', {
      kind: 'group',
      tenant: group.attributes.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${group.attributes.tenantId.attributes.value}/group/${groupId}`,
      name: payload.name,
      description: payload.description,
    });

    if (payload.name !== undefined) {
      const newName = payload.name.trim();
      if (newName.length === 0) {
        throw new BadValueError('Group name cannot be empty');
      }
      if (newName !== group.attributes.name) {
        const existing = await this.groupRepo.getByName(newName, group.attributes.tenantId);
        if (existing && existing.id.attributes.value !== group.id.attributes.value) {
          throw new UniqueConstraintViolationError(
            `Group with name ${newName} already exists in tenant ${group.attributes.tenantId.attributes.value}`,
          );
        }
        group.renameGroup(newName, userId);
      }
    }

    if (payload.description !== undefined) {
      group.updateDescription(payload.description, userId);
    }

    if (payload.roleIds !== undefined && payload.roleIds.length > 0) {
      // Fetch role information for the provided role IDs
      const rolePromises = payload.roleIds.map(async roleId =>
        this.roleRepo.getRoleById(group.attributes.tenantId, new UUID(roleId)),
      );
      const roleResults = await Promise.all(rolePromises);

      // Filter out null results and extract role info
      const roles = roleResults
        .filter((result): result is { role: Role } => result !== null)
        .map(result => ({
          id: result.role.id,
          name: result.role.attributes.name,
          description: result.role.attributes.description,
        }));

      group.assignRoles(roles, principal.userId);
    } else if (payload.roleIds !== undefined && payload.roleIds.length === 0) {
      // Clear all roles if empty array is provided
      group.assignRoles([], principal.userId);
    }

    return await this.groupRepo.save(group);
  }

  private async isUserManager(userId: UUID): Promise<boolean> {
    const userRoles = await this.userRepo.getById(userId);
    if (!userRoles) return false;

    if (userRoles.roles === undefined || userRoles.roles.length === 0) return false;

    const checkUserManagerRole = userRoles.roles.filter(role => role.attributes.name === 'User Manager');
    if (checkUserManagerRole.length === 0) return false;

    return true;
  }

  async getGroupMembers(
    principal: Principal,
    tenantId: UUID,
    groupId: UUID,
    search?: string,
    page = 1,
    pageSize = 20,
  ): Promise<GroupMembersDTO> {
    const isUserManager = await this.isUserManager(principal.userId);
    if (!isUserManager) throw new UnauthorizedError(`You don't have enough authorization to perform this action`);

    const group = await this.groupRepo.getGroupByIdAndTenant(groupId, tenantId);
    if (group === null) {
      throw new NotFoundError(
        `Group with id ${groupId.attributes.value} does not exist or does not belong to the same tenant as the user`,
      );
    }
    const { members, total } = await this.groupRepo.getGroupMembers(groupId, search, page, pageSize);

    return { members, total, page, pageSize };
  }

  async addUsersToGroup(principal: Principal, tenantId: UUID, groupId: UUID, userIds: string[]): Promise<void> {
    if (userIds.length === 0) throw new BadValueError('userIds required');

    const isUserManager = await this.isUserManager(principal.userId);
    if (!isUserManager) throw new UnauthorizedError(`You don't have enough authorization to perform this action`);

    const group = await this.groupRepo.getGroupByIdAndTenant(groupId, tenantId);
    if (group === null) {
      throw new NotFoundError(
        `Group with id ${groupId.attributes.value} does not exist or does not belong to the same tenant as the user`,
      );
    }
    const userUUIDs = userIds.map(id => new UUID(id));

    const uniqueUserIds = Array.from(new Set(userUUIDs));
    const validUserIds = await this.groupRepo.validateUsersExistAndBelongToTenant(
      uniqueUserIds,
      group.attributes.tenantId,
    );

    if (typeof validUserIds === 'boolean') {
      throw new NotFoundError('One or more users do not exist or do not belong to the specified tenant');
    }

    const validUUIDs = validUserIds.map(id => new UUID(id));
    await this.groupRepo.addUsersToGroup(principal, group, validUUIDs);
  }

  async removeUserFromGroup(principal: Principal, tenantId: UUID, groupId: UUID, userId: UUID): Promise<void> {
    const isUserManager = await this.isUserManager(principal.userId);
    if (!isUserManager) throw new UnauthorizedError(`You don't have enough authorization to perform this action`);

    const group = await this.groupRepo.getGroupByIdAndTenant(groupId, tenantId);
    if (group === null) {
      throw new NotFoundError(
        `Group with id ${groupId.attributes.value} does not exist or does not belong to the same tenant as the user`,
      );
    }

    const userGroupMap = await this.groupRepo.isUserMemberOfGroup(groupId, userId);

    if (!userGroupMap) {
      throw new NotFoundError('User is not a member of the group');
    }

    await this.groupRepo.removeUserFromGroup(groupId, userId);
  }
}
