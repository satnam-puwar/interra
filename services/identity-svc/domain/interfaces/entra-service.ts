export interface EntraCheckUserResponse {
  exists: boolean;
  email?: string;
  id?: string;
}

export interface IEntraRepository {
  checkUserByEmail(email: string): Promise<EntraCheckUserResponse>;
}

export interface IEntraService {
  checkUserExists(email: string): Promise<EntraCheckUserResponse>;
}
