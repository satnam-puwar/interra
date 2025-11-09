export interface EntraCheckUserResponse {
  firstname?: string;
  lastname?: string;
  exists: boolean;
  email?: string;
  id?: string;
  middlename?: string;
  username?: string;
}

export interface IEntraRepository {
  checkUserByEmail(email: string): Promise<EntraCheckUserResponse>;
}

export interface IEntraService {
  checkUserExists(email: string): Promise<EntraCheckUserResponse>;
}
