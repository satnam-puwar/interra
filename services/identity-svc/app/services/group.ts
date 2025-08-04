import type { Group } from "@domain/entities";
import type { GroupPayload } from "@domain/interfaces/group-service";
import type { IGroupRepository } from "@domain/interfaces/group-repo";
import type { IGroupService } from "@domain/interfaces/group-service";
import { UUID } from "@intterra/shared-domain/value-objects";
import { UniqueConstraintViolationError } from "@intterra/errors";

export class GroupService implements IGroupService {
  constructor(private readonly groupRepo: IGroupRepository) {}

  async createGroup(payload: GroupPayload): Promise<Group> {

    const existingGroup = await this.groupRepo.getByName(payload.name, new UUID(payload.tenantId));
    if (existingGroup) {
      throw new UniqueConstraintViolationError(`Group with name ${payload.name} already exists in tenant ${payload.tenantId}`);
    }

    return this.groupRepo.add({
      ...payload,
      tenantId: new UUID(payload.tenantId),
      createdBy: new UUID(payload.createdBy),
    });
  }
}