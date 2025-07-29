import type { UUID } from "@intterra/shared-domain/value-objects";

export interface CreateUserPayloadData {
  authId: string;
  firstName?: string | null;
  middleName?: string | null;
  lastName?: string | null;
  password: string;
  email: string;
  username: string;
  mfaName?: string | null;
  mfaEnable?: boolean;
  isSystemApplicationUser?: boolean;
  isActive?: boolean;
  createdBy: string;
  tenantId: UUID;
  roleIds?: string[];
  groupIds?: string[];
}
