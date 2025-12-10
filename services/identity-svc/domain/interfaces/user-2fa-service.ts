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
      method: 'authenticator';
      email?: never;
    };

export type UserCodeRequest = {
  externalAuthTenantId: UUID;
  authId: UUID;
  method: 'email';
  email: string;
};

export type UserActivate2FaRequest =
  | {
      tenantId: UUID;
      userId: UUID;
      method: 'email';
      email: string;
      code: string;
      secret?: never;
    }
  | {
      tenantId: UUID;
      userId: UUID;
      method: 'authenticator';
      code: string;
      secret: string;
      email?: never;
    };

export type User2FaActivateRequest =
  | {
      externalAuthTenantId: UUID;
      authId: UUID;
      method: 'email';
      email: string;
      code: string;
      secret?: never;
    }
  | {
      externalAuthTenantId: UUID;
      authId: UUID;
      method: 'authenticator';
      code: string;
      secret: string;
      email?: never;
    };

export interface UserDeactivate2FaRequest {
  tenantId: UUID;
  userId: UUID;
  method: 'email' | 'authenticator';
  code: string;
}

export interface User2FaDeactivateRequest {
  externalAuthTenantId: UUID;
  authId: UUID;
  method: 'email' | 'authenticator';
  code: string;
}

export type User2FaPayload = {
  method: 'email' | 'authenticator';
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
  recoveryCodes: string[];
}

export interface IUser2FaService {
  send2FaCode(principal: Principal, body: User2FaRequest): Promise<Send2FaCodeResponse>;
  activate2Fa(principal: Principal, body: UserActivate2FaRequest): Promise<Activate2FaResponse>;
  deactivate2Fa(principal: Principal, body: UserDeactivate2FaRequest): Promise<string>;
}
