import { Group } from "@domain/entities";
import type { IGroupRepository } from "@domain/interfaces/group-repo";
import type { GroupPayload, IGroupService } from "@domain/interfaces/group-service";
import type { IAuthorizationService, Principal } from "@intterra/authz";
import {
  NotFoundError,
  UniqueConstraintViolationError,
} from "@intterra/errors";
import type { UUID } from "@intterra/shared-domain/value-objects/uuid";

export class GroupService implements IGroupService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly groupRepo: IGroupRepository
  ) {}

  async createGroup(payload: GroupPayload, principal: Principal): Promise<Group> {
    const { userId } = principal;
    await this.authz.enforceOrThrow(principal, "group:create", {
      kind: "group",
      name: payload.name,
      dom: payload.tenantId
    });

    const existingGroup = await this.groupRepo.getByName(
      payload.name,
      payload.tenantId
    );
    if (existingGroup) {
      throw new UniqueConstraintViolationError(
        `Group with name ${payload.name} already exists in tenant ${payload.tenantId.attributes.value}`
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
      userId
    );
    return this.groupRepo.save(group);
  }

  async deleteGroup(id: UUID, principal: Principal): Promise<Group> {
    const group = await this.groupRepo.getById(id);
    if (!group) {
      throw new NotFoundError(`Group with id ${id.attributes.value} not found`);
    }

    if (!group.attributes.isActive) {
      throw new Error(
        `Group with id ${id.attributes.value} is already inactive`
      );
    }

    group.deactivate(principal.userId);
    return await this.groupRepo.save(group);
  }

  async getGroupsByTenantId(tenantId: UUID, _sub: Principal): Promise<Group[]> {
    return await this.groupRepo.getByTenantId(tenantId);
  }

  async getGroupById(id: UUID, _sub: Principal): Promise<Group | null> {
    return await this.groupRepo.getById(id);
  }
}
