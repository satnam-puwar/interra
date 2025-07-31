export interface CreateUserPayloadData {
  authId: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  password: string;
  email: string;
  username: string;
  mfaName?: string;
  mfaEnable?: boolean;
  isSystemApplicationUser?: boolean;
  isActive?: boolean;
  createdBy: string;
  tenantId: string;
  roleIds?: string[];
  groupIds?: string[];
}
