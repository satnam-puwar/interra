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
    it('should return default password policy with authorization', async () => {
      const mockPrincipal = {
        userId: new UUID('550e8400-e29b-41d4-a716-446655440000'),
        tenantId: new UUID('550e8400-e29b-41d4-a716-446655440001'),
      } as any;

      const result = await service.getDefaultPasswordPolicy(mockPrincipal);

      expect(result).toEqual(mockDefaultPolicy);
      expect(mockRepo.get).toHaveBeenCalledOnce();
      expect(mockAuthz.enforceOrThrow).toHaveBeenCalledWith(mockPrincipal, 'tenant:read', {
        kind: 'tenant',
        service: 'identity',
        tenant: new UUID('550e8400-e29b-41d4-a716-446655440001'),
        uri: 'tenant/550e8400-e29b-41d4-a716-446655440001/default-password-policy',
      });
    });
  });

  describe('updateDefaultPasswordPolicy', () => {
    const mockPrincipal = {
      userId: new UUID('550e8400-e29b-41d4-a716-446655440000'),
      tenantId: new UUID('550e8400-e29b-41d4-a716-446655440001'),
    } as any;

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

      const result = await service.updateDefaultPasswordPolicy(payload, mockPrincipal);

      expect(result).toEqual(mockDefaultPolicy);
      expect(mockAuthz.enforceOrThrow).toHaveBeenCalledWith(mockPrincipal, 'tenant:write', {
        kind: 'tenant',
        service: 'identity',
        tenant: new UUID('550e8400-e29b-41d4-a716-446655440001'),
        uri: 'tenant/550e8400-e29b-41d4-a716-446655440001/default-password-policy',
      });
      expect(mockRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({
          minLength: 10,
          maxLength: 20,
          enforceHistory: false,
          historyCount: null,
        }),
        mockPrincipal.userId,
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

      await expect(service.updateDefaultPasswordPolicy(payload, mockPrincipal)).rejects.toThrow(
        BadValueError,
      );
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

      await expect(service.updateDefaultPasswordPolicy(payload, mockPrincipal)).rejects.toThrow(
        BadValueError,
      );
    });

    it('should propagate authorization errors', async () => {
      mockAuthz.enforceOrThrow = vi.fn().mockRejectedValue(new Error('Unauthorized'));

      const payload = {
        minLength: 8,
        maxLength: 16,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        history: { enabled: false },
        maxAge: { enabled: false },
        minAge: { enabled: false },
        requireChangeOnFirstLogin: false,
      };

      await expect(service.updateDefaultPasswordPolicy(payload, mockPrincipal)).rejects.toThrow(
        'Unauthorized',
      );
    });

    it('should validate maxAge days when maxAge is enabled', async () => {
      const payload = {
        minLength: 8,
        maxLength: 16,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        history: { enabled: false },
        maxAge: { enabled: true, days: null },
        minAge: { enabled: false },
        requireChangeOnFirstLogin: false,
      };
      await expect(service.updateDefaultPasswordPolicy(payload, mockPrincipal)).rejects.toThrow(
        BadValueError,
      );
    });

    it('should validate minAge days when minAge is enabled', async () => {
      const payload = {
        minLength: 8,
        maxLength: 16,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        history: { enabled: false },
        maxAge: { enabled: false },
        minAge: { enabled: true, days: null },
        requireChangeOnFirstLogin: false,
      };
      await expect(service.updateDefaultPasswordPolicy(payload, mockPrincipal)).rejects.toThrow(
        BadValueError,
      );
    });

    it('should handle repository errors', async () => {
      mockRepo.update = vi.fn().mockRejectedValue(new Error('Database error'));

      const payload = {
        minLength: 8,
        maxLength: 16,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        history: { enabled: false },
        maxAge: { enabled: false },
        minAge: { enabled: false },
        requireChangeOnFirstLogin: false,
      };

      await expect(service.updateDefaultPasswordPolicy(payload, mockPrincipal)).rejects.toThrow(
        'Database error',
      );
    });

    it('should validate minimum length is at least 1', async () => {
      const payload = {
        minLength: 0,
        maxLength: 16,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        history: { enabled: false },
        maxAge: { enabled: false },
        minAge: { enabled: false },
        requireChangeOnFirstLogin: false,
      };

      await expect(service.updateDefaultPasswordPolicy(payload, mockPrincipal)).rejects.toThrow(
        'Minimum password length must be at least 1',
      );
    });

    it('should validate history count upper bound when history is enabled', async () => {
      const payload = {
        minLength: 8,
        maxLength: 16,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        history: { enabled: true, count: 25 },
        maxAge: { enabled: false },
        minAge: { enabled: false },
        requireChangeOnFirstLogin: false,
      };

      await expect(service.updateDefaultPasswordPolicy(payload, mockPrincipal)).rejects.toThrow(
        'Password history count cannot exceed 24 when enabled',
      );
    });

    it('should validate maxAge upper bound when maxAge is enabled', async () => {
      const payload = {
        minLength: 8,
        maxLength: 16,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        history: { enabled: false },
        maxAge: { enabled: true, days: 400 },
        minAge: { enabled: false },
        requireChangeOnFirstLogin: false,
      };

      await expect(service.updateDefaultPasswordPolicy(payload, mockPrincipal)).rejects.toThrow(
        'Maximum password age cannot exceed 365 days when enabled',
      );
    });

    it('should validate minAge upper bound when minAge is enabled', async () => {
      const payload = {
        minLength: 8,
        maxLength: 16,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        history: { enabled: false },
        maxAge: { enabled: false },
        minAge: { enabled: true, days: 100 },
        requireChangeOnFirstLogin: false,
      };

      await expect(service.updateDefaultPasswordPolicy(payload, mockPrincipal)).rejects.toThrow(
        'Minimum password age cannot exceed 90 days when enabled',
      );
    });

    it('should validate minAge is less than maxAge when both are enabled', async () => {
      const payload = {
        minLength: 8,
        maxLength: 16,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        history: { enabled: false },
        maxAge: { enabled: true, days: 30 },
        minAge: { enabled: true, days: 30 },
        requireChangeOnFirstLogin: false,
      };

      await expect(service.updateDefaultPasswordPolicy(payload, mockPrincipal)).rejects.toThrow(
        'Maximum validity days of a password must be greater than minimum validity days',
      );
    });
  });

  describe('getDefaultPasswordPolicy authorization errors', () => {
    it('should propagate authorization errors on get', async () => {
      const mockPrincipal = {
        userId: new UUID('550e8400-e29b-41d4-a716-446655440000'),
        tenantId: new UUID('550e8400-e29b-41d4-a716-446655440001'),
      } as any;

      mockAuthz.enforceOrThrow = vi.fn().mockRejectedValue(new Error('Unauthorized'));

      await expect(service.getDefaultPasswordPolicy(mockPrincipal)).rejects.toThrow('Unauthorized');
    });

    it('should handle repository errors on get', async () => {
      const mockPrincipal = {
        userId: new UUID('550e8400-e29b-41d4-a716-446655440000'),
        tenantId: new UUID('550e8400-e29b-41d4-a716-446655440001'),
      } as any;

      mockRepo.get = vi.fn().mockRejectedValue(new Error('Database error'));

      await expect(service.getDefaultPasswordPolicy(mockPrincipal)).rejects.toThrow(
        'Database error',
      );
    });
  });
});
