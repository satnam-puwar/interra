import { Group } from '@domain/entities';
import type { GroupPayload, GroupUpdatePayload } from '@domain/interfaces/group-service';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { IGroupService } from '@domain/interfaces/group-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError, NotFoundError, UniqueConstraintViolationError } from '@intterra/errors';
import type { GroupMembersResponse, GroupMemberDto } from '../dtos/group';

export class GroupService implements IGroupService {
  constructor(private readonly groupRepo: IGroupRepository) {}

  async createGroup(payload: GroupPayload): Promise<Group> {
    const existingGroup = await this.groupRepo.getByName(payload.name, new UUID(payload.tenantId));
    if (existingGroup) {
      throw new UniqueConstraintViolationError(
        `Group with name ${payload.name} already exists in tenant ${payload.tenantId}`,
      );
    }

    const group = Group.create(
      {
        name: payload.name,
        description: payload.description ?? null,
        tenantId: new UUID(payload.tenantId),
        isActive: payload.isActive ?? true,
      },
      new UUID(payload.createdBy),
      new UUID(payload.createdBy),
    );
    return this.groupRepo.save(group);
  }

  async deleteGroup(id: string, userId: string): Promise<Group> {
    const actorUuid = new UUID(userId);
    const group = await this.groupRepo.getById(new UUID(id));
    if (!group) {
      throw new NotFoundError(`Group with id ${id} not found`);
    }
    if (!group.attributes.isActive) {
      throw new Error(`Group with id ${id} is already inactive`);
    }
    group.deactivate(actorUuid);
    return await this.groupRepo.save(group);
  }

  async getGroupsByTenantId(tenantId: string): Promise<Group[]> {
    return await this.groupRepo.getByTenantId(new UUID(tenantId));
  }

  async getGroupById(id: string): Promise<Group | null> {
    return await this.groupRepo.getById(new UUID(id));
  }

  async updateGroup(id: string, payload: GroupUpdatePayload, actorId: string): Promise<Group> {
    const actorUuid = new UUID(actorId);
    const group = await this.groupRepo.getById(new UUID(id));
    if (!group) {
      throw new NotFoundError(`Group with id ${id} not found`);
    }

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
        group.renameGroup(newName, actorUuid);
      }
    }

    if (payload.description !== undefined) {
      group.updateDescription(payload.description, actorUuid);
    }

    if (payload.roleIds !== undefined) {
      group.assignRoles(
        payload.roleIds.map(id => new UUID(id)),
        actorUuid,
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

  async getUsersNotInGroup(
    groupId: string,
    search?: string,
    page = 1,
    pageSize = 20,
  ): Promise<{ users: GroupMemberDto[]; total: number }> {
    return await this.groupRepo.getUsersNotInGroup(groupId, search, page, pageSize);
  }
}
