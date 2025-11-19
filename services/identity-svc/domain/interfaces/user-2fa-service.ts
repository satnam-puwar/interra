import type { Principal } from '@intterra/authz'; // Adjust import path as needed
import type { UUID } from '@intterra/shared-domain/value-objects';

export type User2FaRequest = {
  tenantId: UUID;
  userId: UUID;
  method: 'email' | 'authenticator';
  email?: string | undefined;
};

export type UserCodeRequest = {
  tenantId: UUID;
<<<<<<< HEAD
  userId: UUID;
=======
  authId: UUID;
>>>>>>> ebb94167f5b9b58b7f651df2f246008af0bf28d9
  method: 'email';
  email: string | undefined;
};
export interface UserActivate2FaRequest {
  tenantId: UUID;
  userId: UUID;
  code: string;
  email?: string; // Optional for authenticator method
  method: 'email' | 'authenticator';
  secret?: string;
}

export interface User2FaActivateRequest {
  tenantId: UUID;
  authId: UUID;
  method: 'email' | 'authenticator';
  code: string;
  email?: string; // Optional for authenticator method
  secret?: string;
}

export interface UserDeactivate2FaRequest {
  tenantId: UUID;
  userId: UUID;
  method: 'email' | 'authenticator';
  code: string;
}

export interface User2FaDeactivateRequest {
  tenantId: UUID;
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
  message: string;
  twoFactorId?: string;
  code?: string;
}

export interface IUser2FaService {
  send2FaCode(principal: Principal, body: User2FaRequest): Promise<Send2FaCodeResponse>;
  activate2Fa(principal: Principal, body: UserActivate2FaRequest): Promise<Activate2FaResponse>;
  deactivate2Fa(principal: Principal, body: UserDeactivate2FaRequest): Promise<string>;
}
