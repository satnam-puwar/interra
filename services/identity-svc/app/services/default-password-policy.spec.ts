import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DefaultPasswordPolicyService } from './default-password-policy';
import type { IDefaultPasswordRepository } from '@domain/interfaces/default-password-repo';
import type { IAuthorizationService } from '@intterra/authz';
import { DefaultPasswordPolicy } from '@domain/entities/default-password-policy';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

describe('DefaultPasswordPolicyService', () => {
  let service: DefaultPasswordPolicyService;
  let mockRepo: IDefaultPasswordRepository;
  let mockAuthz: IAuthorizationService;

  const mockDefaultPolicy = new DefaultPasswordPolicy(
    {
      minLength: 8,
      maxLength: 8,
      requireUppercase: true,
      requireLowercase: true,
      requireNumber: true,
      requireSpecialChar: false,
      enforceHistory: true,
      historyCount: 3,
      enableMaxAge: true,
      maxAgeDays: 90,
      enableMinAge: true,
      minAgeDays: 1,
      requireChangeOnFirstLogin: true,
    },
    {
      id: new UUID('123e4567-e89b-12d3-a456-426614174000'),
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: new UUID('12345678-1234-4123-a123-123456789012'),
      updatedBy: new UUID('12345678-1234-4123-a123-123456789012'),
    },
  );

  beforeEach(() => {
    mockRepo = {
      get: vi.fn().mockResolvedValue(mockDefaultPolicy),
      update: vi.fn().mockResolvedValue(mockDefaultPolicy),
    };

    mockAuthz = {
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    } as any;

    service = new DefaultPasswordPolicyService(mockRepo, mockAuthz);
  });

  describe('getDefaultPasswordPolicy', () => {
    it('should return default password policy without authentication', async () => {
      const result = await service.getDefaultPasswordPolicy();

      expect(result).toEqual(mockDefaultPolicy);
      expect(mockRepo.get).toHaveBeenCalledOnce();
      expect(mockAuthz.enforceOrThrow).not.toHaveBeenCalled();
    });

    it('should enforce authorization when principal is provided', async () => {
      const mockPrincipal = {
        userId: new UUID('user-id'),
        tenantId: new UUID('tenant-id'),
      } as any;

      await service.getDefaultPasswordPolicy(mockPrincipal);

      expect(mockAuthz.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'tenant:read',
        expect.objectContaining({
          kind: 'tenant',
          tenant: 'tenant-id',
        }),
      );
    });
  });

  describe('updateDefaultPasswordPolicy', () => {
    it('should update default password policy successfully', async () => {
      const payload = {
        minLength: 10,
        maxLength: 20,
        requireUppercase: true,
        requireLowercase: true,
        requireNumber: true,
        requireSpecialChar: true,
        history: { enabled: false },
        maxAge: { enabled: false },
        minAge: { enabled: false },
        requireChangeOnFirstLogin: false,
      };

      const result = await service.updateDefaultPasswordPolicy(payload);

      expect(result).toEqual(mockDefaultPolicy);
      expect(mockRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({
          minLength: 10,
          maxLength: 20,
          enforceHistory: false,
          historyCount: null,
        }),
        expect.any(UUID),
      );
    });

    it('should validate max length is not less than min length', async () => {
      const payload = {
        minLength: 10,
        maxLength: 5,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        history: { enabled: false },
        maxAge: { enabled: false },
        minAge: { enabled: false },
        requireChangeOnFirstLogin: false,
      };

      await expect(service.updateDefaultPasswordPolicy(payload)).rejects.toThrow(BadValueError);
    });

    it('should validate history count when history is enabled', async () => {
      const payload = {
        minLength: 8,
        maxLength: 16,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        history: { enabled: true, count: null },
        maxAge: { enabled: false },
        minAge: { enabled: false },
        requireChangeOnFirstLogin: false,
      };

      await expect(service.updateDefaultPasswordPolicy(payload)).rejects.toThrow(BadValueError);
    });
  });
});
