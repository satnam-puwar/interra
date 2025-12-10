import type {
  User2FaActivateRequest,
  User2FaDeactivateRequest,
  Send2FaCodeResponse,
  Activate2FaResponse,
  UserCodeRequest,
} from '@domain/interfaces/user-2fa-service';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IUser2FaRepository {
  sendEmailCode(body: UserCodeRequest): Promise<Send2FaCodeResponse>;
  generateTotpSecret(externalAuthTenantId: UUID): Promise<Send2FaCodeResponse>;
  activate2Fa(body: User2FaActivateRequest): Promise<Activate2FaResponse>;
  deactivate2Fa(body: User2FaDeactivateRequest): Promise<string>;
}
