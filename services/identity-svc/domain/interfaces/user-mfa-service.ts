import type { UserMfa } from '@domain/entities/user-mfa';

export interface UserMfaPayload {
  userId: string;
  mfaType: string; // e.g., "phone" | "email" | "authenticator" | "fusionauth"
  mfaValue?: string | null;
  isEnabled?: boolean;
  createdBy: string;
}

export interface UserMfaUpdatePayload {
  mfaValue?: string | null;
  isEnabled?: boolean;
}

export interface IUserMfaService {
  addMfa(payload: UserMfaPayload): Promise<UserMfa>;
  getMfaByUserId(userId: string): Promise<UserMfa[]>;
}
