import type { IMfaRepository, MfaCodeRecord } from '@domain/interfaces/mfa-repo';

export class InMemoryMfaRepository implements IMfaRepository {
  private readonly mfaStore: Map<string, MfaCodeRecord>;

  constructor() {
    this.mfaStore = new Map();
  }

  async storeMfaCode(userId: string, code: string, expiresAt: number): Promise<void> {
    this.mfaStore.set(userId, { userId, code, expiresAt });

    await Promise.resolve();
  }

  async getMfaCode(userId: string): Promise<MfaCodeRecord | null> {
    const record = this.mfaStore.get(userId);
    await Promise.resolve();
    return record ?? null;
  }

  async clearMfaCode(userId: string): Promise<void> {
    await Promise.resolve();
    this.mfaStore.delete(userId);
  }
}
