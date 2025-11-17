import type {
  UserActivate2FaRequest,
  User2FaRequest,
  UserDeactivate2FaRequest,
  Send2FaCodeResponse,
  Activate2FaResponse,
} from '@domain/interfaces/user-2fa-service';

export interface IUser2FaRepository {
  sendEmailCode(body: Extract<User2FaRequest, { method: 'email' }>): Promise<Send2FaCodeResponse>;
  generateTotpSecret(tenantId: string): Promise<{ secret: string; secretBase32Encoded: string }>;
  activate2Fa(body: UserActivate2FaRequest): Promise<Activate2FaResponse>;
  deactivate2Fa(body: UserDeactivate2FaRequest): Promise<string>;
}
