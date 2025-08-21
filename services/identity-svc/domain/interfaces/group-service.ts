import type { Group } from '@domain/entities';

export interface GroupPayload {
  name: string;
  description?: string | null;
  tenantId: string;
  isActive?: boolean;
  createdBy: string;
}

export interface GroupUpdatePayload {
  name?: string;
  description?: string | null;
  roleIds?: string[];
}

export interface IGroupService {
  createGroup(payload: GroupPayload): Promise<Group>;
  deleteGroup(id: string, userId: string): Promise<Group>;
  getGroupsByTenantId(tenantId: string): Promise<Group[]>;
  getGroupById(id: string): Promise<Group | null>;
  updateGroup(id: string, payload: GroupUpdatePayload, actorId: string): Promise<Group>;
}
