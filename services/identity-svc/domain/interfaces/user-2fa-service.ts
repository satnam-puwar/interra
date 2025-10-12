import type { Principal } from '@intterra/authz'; // Adjust import path as needed
import type { UUID } from 'crypto';

export interface User2FaRequest {
  tenantId: UUID;
  userId: UUID;
  method: 'email' | 'sms' | 'authenticator';
  email: string;
}
export interface UserActivate2FaRequest {
  tenantId: UUID;
  userId: UUID;
  code: string;
  email: string;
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
  email: string;
  code: string;
  secret?: string;
};

export interface IUser2FaService {
  send2FaCode(principal: Principal, body: User2FaRequest): Promise<string>;
  activate2Fa(principal: Principal, body: UserActivate2FaRequest): Promise<object>;
  deactivate2Fa(principal: Principal, body: UserDeactivate2FaRequest): Promise<string>;
}
