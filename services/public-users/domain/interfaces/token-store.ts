export interface TokenStore {
  storeAccessToken(token: string, userEmail: string, ttlSeconds: number): Promise<void>;
  storeRefreshToken(token: string, userId: string, ttlSeconds: number): Promise<void>;
  getAccessToken(token: string): Promise<string | null>;
  getRefreshTokenUser(token: string): Promise<string | null>;
  revokeRefreshToken(token: string): Promise<void>;
  revokeAccessToken(token: string): Promise<void>;
}
