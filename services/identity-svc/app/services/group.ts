import { Group } from '@domain/entities';
import type {
  GroupPayload,
  GroupRoleResponse,
  GroupUpdatePayload,
} from '@domain/interfaces/group-service';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { IGroupService } from '@domain/interfaces/group-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError, NotFoundError, UniqueConstraintViolationError } from '@intterra/errors';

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

    return await this.groupRepo.save(group);
  }

  async assignRolesToGroup(
    groupId: string,
    roleIds: string[],
    actorId: string,
  ): Promise<GroupRoleResponse[]> {
    const groupUuid = new UUID(groupId);
    const actorUuid = new UUID(actorId);
    // check if group exist or not
    const group = await this.groupRepo.getById(groupUuid);
    if (!group) {
      throw new NotFoundError(`Group with id ${groupId} not found`);
    }
    if (roleIds.length === 0) {
      throw new BadValueError('Role IDs cannot be empty');
    }
    await this.groupRepo.removeRolesFromGroup(groupUuid);
    await this.groupRepo.assignRolesToGroup(
      groupUuid,
      roleIds.map(id => new UUID(id)),
      actorUuid,
    );
    const roles = await this.groupRepo.getRolesByGroupId(groupUuid);
    return roles;
  }
}
