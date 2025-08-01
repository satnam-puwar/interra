export interface MfaCodeRecord {
  userId: string;
  code: string;
  expiresAt: number;
}

export interface IMfaRepository {
  storeMfaCode(userId: string, code: string, expiresAt: number): Promise<void>;
  getMfaCode(userId: string): Promise<MfaCodeRecord | null>;
  clearMfaCode(userId: string): Promise<void>;
}
