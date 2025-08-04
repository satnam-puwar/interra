import type { Group, GroupAttributes } from '@domain/entities/group';
import type { UUID } from '@intterra/shared-domain/value-objects';



export type AddGroupRequest = GroupAttributes & {
  createdBy: UUID;
};

export interface IGroupRepository {
  add(payload:AddGroupRequest):Promise<Group>;
  getByName(name: string, tenantId: UUID): Promise<Group | null>;
}