import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PasswordValidationService } from './password-validation.service';
import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import type { IDefaultPasswordRepository } from '@domain/interfaces/default-password-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError, ConfigurationError } from '@intterra/errors';
import { PasswordPolicy } from '@domain/entities/password-policy';
import { DefaultPasswordPolicy } from '@domain/entities/default-password-policy.entity';

describe('PasswordValidationService', () => {
  let service: PasswordValidationService;
  let mockPasswordPolicyRepo: IPasswordRepository;
  let mockDefaultPasswordPolicyRepo: IDefaultPasswordRepository;
  let tenantId: UUID;

  const createMockPasswordPolicy = (overrides: Partial<any> = {}): PasswordPolicy => {
    const userId = new UUID();
    return PasswordPolicy.create(
      {
        tenantId: tenantId.attributes.value,
        minLength: 8,
        maxLength: 128,
        requireUppercase: true,
        requireLowercase: true,
        requireNumber: true,
        requireSpecialChar: true,
        history: { enabled: false, count: 0 },
        maxAge: { enabled: false, days: 0 },
        minAge: { enabled: false, days: 0 },
        requireChangeOnFirstLogin: false,
        ...overrides,
      },
      userId,
      userId,
    );
  };

  const createMockDefaultPasswordPolicy = (overrides: Partial<any> = {}): DefaultPasswordPolicy => {
    const userId = new UUID();
    return new DefaultPasswordPolicy(
      {
        minLength: 8,
        maxLength: 128,
        requireUppercase: true,
        requireLowercase: true,
        requireNumber: true,
        requireSpecialChar: true,
        history: { enabled: false },
        maxAge: { enabled: false },
        minAge: { enabled: false },
        requireChangeOnFirstLogin: false,
        ...overrides,
      },
      {
        id: new UUID(),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: userId,
        updatedBy: userId,
      },
    );
  };

  beforeEach(() => {
    tenantId = new UUID();
    mockPasswordPolicyRepo = {
      save: vi.fn(),
      getByTenantId: vi.fn(),
      delete: vi.fn(),
    };
    mockDefaultPasswordPolicyRepo = {
      get: vi.fn(),
      save: vi.fn(),
    };
    service = new PasswordValidationService(mockPasswordPolicyRepo, mockDefaultPasswordPolicyRepo);
  });

  describe('validatePassword', () => {
    describe('with tenant-specific policy', () => {
      it('should validate password that meets all requirements', async () => {
        const policy = createMockPasswordPolicy();
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

        const result = await service.validatePassword('ValidPass123!', tenantId);

        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
        expect(mockPasswordPolicyRepo.getByTenantId).toHaveBeenCalledWith(tenantId);
      });

      it('should return error for password too short', async () => {
        const policy = createMockPasswordPolicy({ minLength: 10 });
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

        const result = await service.validatePassword('Short1!', tenantId);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Password must be at least 10 characters long');
      });

      it('should return error for password too long', async () => {
        const policy = createMockPasswordPolicy({ maxLength: 10 });
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

        const result = await service.validatePassword('VeryLongPassword123!', tenantId);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Password must be at most 10 characters long');
      });

      it('should not enforce maxLength when it is undefined', async () => {
        const policy = createMockPasswordPolicy({ maxLength: undefined });
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

        const result = await service.validatePassword('VeryLongPassword123!WithLotsOfCharacters', tenantId);

        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });

      it('should not enforce maxLength when it is 0', async () => {
        const policy = createMockPasswordPolicy({ maxLength: 0 });
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

        const result = await service.validatePassword('VeryLongPassword123!WithLotsOfCharacters', tenantId);

        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });

      it('should return error for missing uppercase letter', async () => {
        const policy = createMockPasswordPolicy({ requireUppercase: true });
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

        const result = await service.validatePassword('validpass123!', tenantId);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Password must contain at least one uppercase letter');
      });

      it('should return error for missing lowercase letter', async () => {
        const policy = createMockPasswordPolicy({ requireLowercase: true });
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

        const result = await service.validatePassword('VALIDPASS123!', tenantId);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Password must contain at least one lowercase letter');
      });

      it('should return error for missing number', async () => {
        const policy = createMockPasswordPolicy({ requireNumber: true });
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

        const result = await service.validatePassword('ValidPass!', tenantId);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Password must contain at least one number');
      });

      it('should return error for missing special character', async () => {
        const policy = createMockPasswordPolicy({ requireSpecialChar: true });
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

        const result = await service.validatePassword('ValidPass123', tenantId);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Password must contain at least one special character');
      });

      it('should return multiple errors when multiple requirements are not met', async () => {
        const policy = createMockPasswordPolicy({
          minLength: 10,
          requireUppercase: true,
          requireNumber: true,
          requireSpecialChar: true,
        });
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

        const result = await service.validatePassword('short', tenantId);

        expect(result.isValid).toBe(false);
        expect(result.errors).toHaveLength(4);
        expect(result.errors).toContain('Password must be at least 10 characters long');
        expect(result.errors).toContain('Password must contain at least one uppercase letter');
        expect(result.errors).toContain('Password must contain at least one number');
        expect(result.errors).toContain('Password must contain at least one special character');
      });

      it('should allow password when no character requirements are enforced', async () => {
        const policy = createMockPasswordPolicy({
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
        });
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

        const result = await service.validatePassword('simplepass', tenantId);

        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });
    });

    describe('with default policy fallback', () => {
      it('should use default policy when tenant policy does not exist', async () => {
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(null);
        const defaultPolicy = createMockDefaultPasswordPolicy();
        (mockDefaultPasswordPolicyRepo.get as any).mockResolvedValue(defaultPolicy);

        const result = await service.validatePassword('ValidPass123!', tenantId);

        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
        expect(mockPasswordPolicyRepo.getByTenantId).toHaveBeenCalledWith(tenantId);
        expect(mockDefaultPasswordPolicyRepo.get).toHaveBeenCalled();
      });

      it('should throw ConfigurationError when both tenant and default policies are missing', async () => {
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(null);
        (mockDefaultPasswordPolicyRepo.get as any).mockResolvedValue(null);

        await expect(service.validatePassword('ValidPass123!', tenantId)).rejects.toThrow(ConfigurationError);
        await expect(service.validatePassword('ValidPass123!', tenantId)).rejects.toThrow(
          'Default password policy is not configured',
        );
      });

      it('should validate against default policy requirements', async () => {
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(null);
        const defaultPolicy = createMockDefaultPasswordPolicy({
          minLength: 12,
          requireUppercase: true,
          requireSpecialChar: true,
        });
        (mockDefaultPasswordPolicyRepo.get as any).mockResolvedValue(defaultPolicy);

        const result = await service.validatePassword('short123', tenantId);

        expect(result.isValid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);
      });
    });

    describe('special character validation', () => {
      it('should accept common special characters', async () => {
        const policy = createMockPasswordPolicy({ requireSpecialChar: true });
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

        const specialChars = ['!', '@', '#', '$', '%', '^', '&', '*', '(', ')', '-', '_', '=', '+'];
        for (const char of specialChars) {
          const result = await service.validatePassword(`ValidPass123${char}`, tenantId);
          expect(result.isValid).toBe(true);
        }
      });

      it('should accept unicode special characters', async () => {
        const policy = createMockPasswordPolicy({ requireSpecialChar: true });
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

        const result = await service.validatePassword('ValidPass123™', tenantId);

        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });

      it('should reject password with only letters and numbers when special char required', async () => {
        const policy = createMockPasswordPolicy({ requireSpecialChar: true });
        (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

        const result = await service.validatePassword('ValidPass123', tenantId);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('Password must contain at least one special character');
      });
    });
  });

  describe('validatePasswordOrThrow', () => {
    it('should not throw when password is valid', async () => {
      const policy = createMockPasswordPolicy();
      (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

      await expect(service.validatePasswordOrThrow('ValidPass123!', tenantId)).resolves.not.toThrow();
    });

    it('should throw BadValueError when password is invalid', async () => {
      const policy = createMockPasswordPolicy({ minLength: 10 });
      (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

      await expect(service.validatePasswordOrThrow('Short1!', tenantId)).rejects.toThrow(BadValueError);
    });

    it('should include all validation errors in the thrown error message', async () => {
      const policy = createMockPasswordPolicy({
        minLength: 10,
        requireUppercase: true,
        requireNumber: true,
      });
      (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

      await expect(service.validatePasswordOrThrow('short', tenantId)).rejects.toThrow(
        /Password does not meet policy requirements/,
      );
      await expect(service.validatePasswordOrThrow('short', tenantId)).rejects.toThrow(/at least 10 characters long/);
      await expect(service.validatePasswordOrThrow('short', tenantId)).rejects.toThrow(/uppercase letter/);
      await expect(service.validatePasswordOrThrow('short', tenantId)).rejects.toThrow(/number/);
    });

    it('should throw ConfigurationError when default policy is not configured', async () => {
      (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(null);
      (mockDefaultPasswordPolicyRepo.get as any).mockResolvedValue(null);

      await expect(service.validatePasswordOrThrow('ValidPass123!', tenantId)).rejects.toThrow(ConfigurationError);
    });
  });

  describe('edge cases', () => {
    it('should handle empty password', async () => {
      const policy = createMockPasswordPolicy({ minLength: 8 });
      (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

      const result = await service.validatePassword('', tenantId);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Password must be at least 8 characters long');
    });

    it('should handle password with only whitespace', async () => {
      const policy = createMockPasswordPolicy({
        minLength: 8,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: true,
      });
      (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

      const result = await service.validatePassword('        ', tenantId);

      expect(result.isValid).toBe(true); // Whitespace counts as special char
    });

    it('should handle very long passwords', async () => {
      const policy = createMockPasswordPolicy({ maxLength: 256 });
      (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

      const longPassword = 'A'.repeat(1000) + 'a1!';
      const result = await service.validatePassword(longPassword, tenantId);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Password must be at most 256 characters long');
    });

    it('should handle password at exact minimum length', async () => {
      const policy = createMockPasswordPolicy({
        minLength: 8,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
      });
      (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

      const result = await service.validatePassword('12345678', tenantId);

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should handle password at exact maximum length', async () => {
      const policy = createMockPasswordPolicy({
        maxLength: 10,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
      });
      (mockPasswordPolicyRepo.getByTenantId as any).mockResolvedValue(policy);

      const result = await service.validatePassword('1234567890', tenantId);

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });
  });
});
