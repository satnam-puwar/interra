import type {
  UserActivate2FaRequest,
  User2FaRequest,
  UserDeactivate2FaRequest,
  Send2FaCodeResponse,
} from '@domain/interfaces/user-2fa-service';

export interface IUser2FaRepository {
  send2FaCode(body: User2FaRequest): Promise<Send2FaCodeResponse>;
  activate2Fa(body: UserActivate2FaRequest): Promise<object>;
  deactivate2Fa(body: UserDeactivate2FaRequest): Promise<string>;
}
