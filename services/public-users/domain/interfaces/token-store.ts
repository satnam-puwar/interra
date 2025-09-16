export interface TokenStore {
  storeAccessToken(token: string, userId: string, ttlSeconds: number): Promise<void>;
  storeRefreshToken(token: string, userId: string, ttlSeconds: number): Promise<void>;
  getAccessTokenUserId(token: string): Promise<string | null>;
  getRefreshTokenUserId(token: string): Promise<string | null>;
  consumeRefreshToken(token: string): Promise<string | null>;
  revokeRefreshToken(token: string): Promise<void>;
  revokeAccessToken(token: string): Promise<void>;
}
