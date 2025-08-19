import { Group } from "@domain/entities";
import type { GroupPayload } from "@domain/interfaces/group-service";
import type { IGroupRepository } from "@domain/interfaces/group-repo";
import type { IGroupService } from "@domain/interfaces/group-service";
import type { IAuthorizationService, Subject } from "@intterra/authz";
import { UUID } from "@intterra/shared-domain/value-objects";
import {
  NotFoundError,
  UniqueConstraintViolationError,
} from "@intterra/errors";

export class GroupService implements IGroupService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly groupRepo: IGroupRepository
  ) {}

  async createGroup(payload: GroupPayload, subject: Subject): Promise<Group> {
    await this.authz.enforceOrThrow(subject, "group:create", {
      kind: "group",
      name: payload.name,
      dom: payload.tenantId
    });

    const existingGroup = await this.groupRepo.getByName(
      payload.name,
      new UUID(payload.tenantId)
    );
    if (existingGroup) {
      throw new UniqueConstraintViolationError(
        `Group with name ${payload.name} already exists in tenant ${payload.tenantId}`
      );
    }



    const group = Group.create(
      {
        name: payload.name,
        description: payload.description ?? null,
        tenantId: new UUID(payload.tenantId),
        isActive: true,
      },
      new UUID(subject.id),
      new UUID(subject.id)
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
}
