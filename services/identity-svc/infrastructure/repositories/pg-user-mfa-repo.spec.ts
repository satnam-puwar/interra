import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PgUserMfaRepo } from './pg-user-mfa-repo';
import { UserMfa } from '@domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('PgUserMfaRepo', () => {
  let mockClient: any;
  let repo: PgUserMfaRepo;

  beforeEach(() => {
    // Mock the Kysely query builder chain for save
    const executeTakeFirstOrThrow = vi.fn();
    const returningAll = vi.fn(() => ({ executeTakeFirstOrThrow }));
    const onConflict = vi.fn(() => ({ returningAll }));
    const values = vi.fn(() => ({ onConflict }));
    const insertInto = vi.fn(() => ({ values }));
    // Mock the Kysely query builder chain for getByUserId
    const execute = vi.fn();
    const selectAll = vi.fn(() => ({ execute }));
    const where = vi.fn(() => ({ selectAll }));
    const selectFrom = vi.fn(() => ({ where }));
    mockClient = { insertInto, selectFrom };
    repo = new PgUserMfaRepo(mockClient);
  });

  it('should insert a new MFA when none exists', async () => {
    const mfa = UserMfa.create(
      {
        userId: new UUID(crypto.randomUUID()),
        mfaType: 'totp',
        mfaValue: 'secret',
        isEnabled: true,
      },
      new UUID(crypto.randomUUID()),
      new UUID(crypto.randomUUID()),
    );

    const upserted = {
      id: mfa.id.attributes.value,
      userId: mfa.attributes.userId.attributes.value,
      mfaType: mfa.attributes.mfaType,
      mfaValue: mfa.attributes.mfaValue,
      isEnabled: mfa.attributes.isEnabled,
      createdBy: mfa.createdBy.attributes.value,
      updatedBy: mfa.updatedBy.attributes.value,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mockClient
      .insertInto()
      .values()
      .onConflict()
      .returningAll()
      .executeTakeFirstOrThrow.mockResolvedValue(upserted);

    const result = await repo.save(mfa);

    expect(mockClient.insertInto).toHaveBeenCalledWith('identity.user_mfa');
    expect(result).toBeInstanceOf(UserMfa);
    expect(result.attributes.mfaType).toBe('totp');
  });

  it('should update an existing MFA when found', async () => {
    const mfa = UserMfa.create(
      {
        userId: new UUID(crypto.randomUUID()),
        mfaType: 'sms',
        mfaValue: '+1234567890',
        isEnabled: false,
      },
      new UUID(crypto.randomUUID()),
      new UUID(crypto.randomUUID()),
    );

    const upserted = {
      id: mfa.id.attributes.value,
      userId: mfa.attributes.userId.attributes.value,
      mfaType: mfa.attributes.mfaType,
      mfaValue: mfa.attributes.mfaValue,
      isEnabled: mfa.attributes.isEnabled,
      createdBy: mfa.createdBy.attributes.value,
      updatedBy: mfa.updatedBy.attributes.value,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mockClient
      .insertInto()
      .values()
      .onConflict()
      .returningAll()
      .executeTakeFirstOrThrow.mockResolvedValue(upserted);

    const result = await repo.save(mfa);

    expect(mockClient.insertInto).toHaveBeenCalledWith('identity.user_mfa');
    expect(result).toBeInstanceOf(UserMfa);
    expect(result.attributes.mfaType).toBe('sms');
  });

  describe('getByUserId', () => {
    it('should return MFA records for a user', async () => {
      const userId = new UUID(crypto.randomUUID());
      const fakeRow = {
        id: crypto.randomUUID(),
        userId: userId.attributes.value,
        mfaType: 'totp',
        mfaValue: 'secret',
        isEnabled: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: crypto.randomUUID(),
        updatedBy: crypto.randomUUID(),
      };

      const selectChain = {
        where: vi.fn().mockReturnThis(),
        selectAll: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([fakeRow]),
      };
      mockClient.selectFrom.mockReturnValue(selectChain);

      const result = await repo.getByUserId(userId);

      expect(mockClient.selectFrom).toHaveBeenCalledWith('identity.user_mfa');
      expect(result).toHaveLength(1);
      expect(result[0]).toBeInstanceOf(UserMfa);
      expect(result[0].attributes.mfaType).toBe('totp');
    });
  });
});
