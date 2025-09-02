import { Group } from '@domain/entities';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type {
  GroupPayload,
  GroupUpdatePayload,
  IGroupService,
} from '@domain/interfaces/group-service';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { BadValueError, NotFoundError, UniqueConstraintViolationError } from '@intterra/errors';
import type { GroupMembersResponse, GroupMemberDto } from '../dtos/group';
import { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from 'service-name';

export class GroupService implements IGroupService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly groupRepo: IGroupRepository,
  ) {}

  async createGroup(payload: GroupPayload, principal: Principal): Promise<Group> {
    const { userId } = principal;
    await this.authz.enforceOrThrow(principal, 'group:create', {
      kind: 'group',
      name: payload.name,
      tenant: payload.tenantId.attributes.value,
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
    return this.groupRepo.save(group);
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
    const tenantId = group.attributes.tenantId.attributes.value;
    await this.authz.enforceOrThrow(principal, 'group:delete', {
      kind: 'group',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId}/group/${groupId}`,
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
    const tenantId = group.attributes.tenantId.attributes.value;
    await this.authz.enforceOrThrow(principal, 'group:read', {
      kind: 'group',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId}/group/${groupId}`,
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
    const tenantId = group.attributes.tenantId.attributes.value;
    await this.authz.enforceOrThrow(principal, 'group:update', {
      kind: 'group',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId}/group/${groupId}`,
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

    if (payload.roleIds !== undefined) {
      group.assignRoles(
        payload.roleIds.map(id => new UUID(id)),
        principal.userId,
      );
    }

    return await this.groupRepo.save(group);
  }

  async getGroupMembers(
    groupId: string,
    search?: string,
    page = 1,
    pageSize = 20,
  ): Promise<GroupMembersResponse> {
    const { members, total } = await this.groupRepo.getGroupMembers(
      groupId,
      search,
      page,
      pageSize,
    );
    // Assume groupName is fetched elsewhere
    return {
      groupId,
      groupName: '', // TODO: fetch group name
      members,
      total,
      page,
      pageSize,
    };
  }

  async addUsersToGroup(groupId: string, userIds: string[]): Promise<void> {
    await this.groupRepo.addUsersToGroup(groupId, userIds);
  }

  async removeUserFromGroup(groupId: string, userId: string): Promise<void> {
    await this.groupRepo.removeUserFromGroup(groupId, userId);
  }
}
