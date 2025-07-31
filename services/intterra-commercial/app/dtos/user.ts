export interface CreateUserPayloadData {
  authId: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  password: string;
  email: string;
  username: string;
  mfaName?: string | null;
  mfaEnabled?: boolean;
  isSystemApplicationUser?: boolean;
  isActive?: boolean;
  createdBy: string;
  tenantId: string;
  roleIds?: string[];
  groupIds?: string[];
}
