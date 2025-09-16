import type { UserMfa } from '@domain/entities/user-mfa';
import type { Principal } from '@intterra/authz'; // Adjust import path as needed

export interface UserMfaPayload {
  userId: string;
  mfaType: string; // e.g., "phone" | "email" | "authenticator" | "fusionauth"
  mfaValue?: string | null;
  isEnabled: boolean;
}

export interface UserMfaUpdatePayload {
  mfaValue?: string | null;
  isEnabled?: boolean;
}

export interface IUserMfaService {
  addMfa(payload: UserMfaPayload, principal: Principal): Promise<UserMfa>;
  getMfaByUserId(userId: string, principal: Principal): Promise<UserMfa[]>;
}
