import { Group } from "@domain/entities";
import type { GroupPayload, GroupUpdatePayload } from "@domain/interfaces/group-service";
import type { IGroupRepository } from "@domain/interfaces/group-repo";
import type { IGroupService } from "@domain/interfaces/group-service";
import { UUID } from "@intterra/shared-domain/value-objects";
import { NotFoundError, UniqueConstraintViolationError } from "@intterra/errors";

export class GroupService implements IGroupService {
  constructor(private readonly groupRepo: IGroupRepository) {}

  async createGroup(payload: GroupPayload): Promise<Group> {

    const existingGroup = await this.groupRepo.getByName(payload.name, new UUID(payload.tenantId));
    if (existingGroup) {
      throw new UniqueConstraintViolationError(`Group with name ${payload.name} already exists in tenant ${payload.tenantId}`);
    }

    const group = Group.create(
      {
        name: payload.name,
        description: payload.description ?? null,
        tenantId: new UUID(payload.tenantId),
        isActive: payload.isActive ?? true,
      },
      new UUID(payload.createdBy),
      new UUID(payload.createdBy)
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

  async getGroupListByTenantId(tenantId: string): Promise<Group[]> {
    return await this.groupRepo.getAllByTenantId(new UUID(tenantId));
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
      group.renameGroup(payload.name, actorUuid);
    }

    if (payload.description !== undefined) {
      group.updateDescription(payload.description, actorUuid);
    }

    return await this.groupRepo.save(group);
  }
}
