import type { Principal } from '@intterra/authz'; // Adjust import path as needed
import type { UUID } from '@intterra/shared-domain/value-objects';

export type User2FaRequest =
  | {
      tenantId: UUID;
      userId: UUID;
      method: 'email';
      email: string;
    }
  | {
      tenantId: UUID;
      userId: UUID;
      method: 'sms';
    }
  | {
      tenantId: UUID;
      userId: UUID;
      method: 'authenticator';
    };
export interface UserActivate2FaRequest {
  tenantId: UUID;
  userId: UUID;
  code: string;
  email?: string; // Optional for authenticator method
  method: 'email' | 'sms' | 'authenticator';
  secret?: string;
}

export interface UserDeactivate2FaRequest {
  tenantId: UUID;
  userId: UUID;
  method: 'email' | 'sms' | 'authenticator';
  code: string;
}

export type User2FaPayload = {
  method: 'email' | 'sms' | 'authenticator';
  email?: string; // Required for email method, not needed for authenticator
  code: string;
  secret?: string; // Required for authenticator method
};

export interface Send2FaCodeResponse {
  message: string;
  secret?: string; // For authenticator method
  secretBase32Encoded?: string; // Optional base32 encoded secret for authenticator method (frontend generates QR code)
}

export interface Activate2FaResponse {
  message: string;
  twoFactorId?: string;
  code?: string;
}

export interface IUser2FaService {
  send2FaCode(principal: Principal, body: User2FaRequest): Promise<Send2FaCodeResponse>;
  activate2Fa(principal: Principal, body: UserActivate2FaRequest): Promise<Activate2FaResponse>;
  deactivate2Fa(principal: Principal, body: UserDeactivate2FaRequest): Promise<string>;
}
