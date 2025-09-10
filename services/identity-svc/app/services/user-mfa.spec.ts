import { describe, it, expect, vi, beforeEach, type Mocked } from 'vitest';
import { UserMfaService } from './user-mfa';
import { UserMfa } from '@domain/entities';
import type { IUserMfaRepository } from '@domain/interfaces/user-mfa-repo';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('UserMfaService', () => {
  let mockRepo: Mocked<IUserMfaRepository>;
  let service: UserMfaService;
  let principal: {
    subject: string;
    authenticated: boolean;
    userId: UUID;
    tenantId: UUID;
  };

  beforeEach(() => {
    mockRepo = {
      save: vi.fn(),
      getByUserId: vi.fn(),
      enableMfaByType: vi.fn(),
    } as unknown as Mocked<IUserMfaRepository>;

    const mockAuthz = { enforceOrThrow: vi.fn() } as any;
    service = new UserMfaService(mockAuthz, mockRepo);
    const subject = crypto.randomUUID();
    principal = {
      subject,
      authenticated: true,
      userId: new UUID(subject),
      tenantId: new UUID(crypto.randomUUID()),
    };
  });

  describe('addMfa', () => {
    it('should create and save a new MFA with default isEnabled=true', async () => {
      const payload = {
        userId: crypto.randomUUID(),
        mfaType: 'totp',
        mfaValue: 'secret-key',
        isEnabled: false,
      };

      const fakeMfa = UserMfa.create(
        {
          userId: new UUID(payload.userId),
          mfaType: payload.mfaType,
          mfaValue: payload.mfaValue,
          isEnabled: true,
        },
        new UUID(principal.subject),
        new UUID(principal.subject),
      );

      mockRepo.save.mockResolvedValue(fakeMfa);

      const result = await service.addMfa(payload, principal);

      expect(mockRepo.save).toHaveBeenCalledWith(expect.any(UserMfa));
      expect(result).toBe(fakeMfa);
      expect(result.attributes.isEnabled).toBe(true);
    });

    it('should respect isEnabled=false when provided', async () => {
      const payload = {
        userId: crypto.randomUUID(),
        mfaType: 'sms',
        mfaValue: '+1234567890',
        isEnabled: false,
      };

      const fakeMfa = UserMfa.create(
        {
          userId: new UUID(payload.userId),
          mfaType: payload.mfaType,
          mfaValue: payload.mfaValue,
          isEnabled: false,
        },
        new UUID(principal.subject),
        new UUID(principal.subject),
      );

      mockRepo.save.mockResolvedValue(fakeMfa);

      const result = await service.addMfa(payload, principal);

      expect(mockRepo.save).toHaveBeenCalledWith(expect.any(UserMfa));
      expect(result.attributes.isEnabled).toBe(false);
    });
  });

  describe('getMfaByUserId', () => {
    it('should return MFA records for the given userId', async () => {
      const userId = crypto.randomUUID();

      const fakeMfa = UserMfa.create(
        {
          userId: new UUID(userId),
          mfaType: 'totp',
          mfaValue: 'secret',
          isEnabled: true,
        },
        new UUID(userId),
        new UUID(userId),
      );

      mockRepo.getByUserId.mockResolvedValue([fakeMfa]);

      const result = await service.getMfaByUserId(userId, principal);

      expect(mockRepo.getByUserId).toHaveBeenCalledWith(expect.any(UUID));
      expect(result).toHaveLength(1);
      expect(result[0]).toBe(fakeMfa);
    });
  });
});
