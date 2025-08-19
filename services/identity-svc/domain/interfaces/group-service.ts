import type { Group } from "@domain/entities";
import type { Subject} from "@intterra/authz";

export interface GroupPayload {
  name: string;
  description?: string | null;
  tenantId: string;
  isActive: boolean;
}

export interface IGroupService {
  createGroup(payload: GroupPayload, subject: Subject): Promise<Group>;
  deleteGroup(id: string, userId: string): Promise<Group>;
  getGroupsByTenantId(tenantId: string): Promise<Group[]>;
  getGroupById(id: string): Promise<Group | null>;
}