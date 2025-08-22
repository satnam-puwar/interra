import { Group } from '@domain/entities';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type {
  GroupPayload,
  GroupUpdatePayload,
  IGroupService,
} from '@domain/interfaces/group-service';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { BadValueError, NotFoundError, UniqueConstraintViolationError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects/uuid';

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
      dom: payload.tenantId,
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

    group.deactivate(principal.userId);
    return await this.groupRepo.save(group);
  }

  async getGroupsByTenantId(tenantId: UUID, _sub: Principal): Promise<Group[]> {
    return await this.groupRepo.getByTenantId(tenantId);
  }

  async getGroupById(id: UUID, _sub: Principal): Promise<Group | null> {
    return await this.groupRepo.getById(id);
  }

  async updateGroup(id: string, payload: GroupUpdatePayload, principal: Principal): Promise<Group> {
    const { userId } = principal;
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
        group.renameGroup(newName, userId);
      }
    }

    if (payload.description !== undefined) {
      group.updateDescription(payload.description, userId);
    }

    return await this.groupRepo.save(group);
  }
}
