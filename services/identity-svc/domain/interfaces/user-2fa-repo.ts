import type {
  UserActivate2FaRequest,
  UserDeactivate2FaRequest,
  Send2FaCodeResponse,
  Activate2FaResponse,
  UserCodeRequest,
} from '@domain/interfaces/user-2fa-service';

export interface IUser2FaRepository {
  sendEmailCode(body: UserCodeRequest): Promise<Send2FaCodeResponse>;
  generateTotpSecret(tenantId: string): Promise<Send2FaCodeResponse>;
  activate2Fa(body: UserActivate2FaRequest): Promise<Activate2FaResponse>;
  deactivate2Fa(body: UserDeactivate2FaRequest): Promise<string>;
}
