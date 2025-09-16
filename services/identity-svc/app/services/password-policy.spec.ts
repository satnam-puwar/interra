import { PasswordPolicyService } from './password-policy';
import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import type { IUserRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError, UnauthorizedError } from '@intterra/errors';
import { describe, it, expect, beforeEach, vi, type MockedObject } from 'vitest';

// Minimal User shape to satisfy IUserRepository.getById usage in service
function makeUser(overrides: Partial<any> = {}): any {
  const tenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812de');
  return {
    id: new UUID(),
    attributes: {
      tenantId,
      firstName: 'T',
      lastName: 'A',
      email: 't@example.com',
    },
    roles: [
      {
        id: new UUID(),
        attributes: { name: 'Tenant Admin', description: 'Admin' },
      },
    ],
    ...overrides,
  };
}

function makePolicyEntity(attrs: any): any {
  return {
    id: new UUID(),
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: new UUID(),
    updatedBy: new UUID(),
    attributes: attrs,
  };
}

describe('PasswordPolicyService', () => {
  let userRepo: MockedObject<IUserRepository>;
  let passwordRepo: MockedObject<IPasswordRepository>;
  let service: PasswordPolicyService;

  const userId = new UUID('550e8400-e29b-41d4-a716-446655440000');
  const tenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

  const basePayload = {
    minLength: 10,
    maxLength: 12,
    requireUppercase: true,
    requireLowercase: true,
    requireNumber: true,
    requireSpecialChar: false,
    enforceHistory: true,
    historyCount: 2,
    enableMaxAge: true,
    maxAgeDays: 30,
    enableMinAge: false,
    minAgeDays: null,
    requireChangeOnFirstLogin: false,
  };

  beforeEach(() => {
    userRepo = {
      getById: vi.fn(),
    } as unknown as MockedObject<IUserRepository>;
    passwordRepo = {
      save: vi.fn(),
      getByTenantId: vi.fn(),
    } as unknown as MockedObject<IPasswordRepository>;
    service = new PasswordPolicyService(passwordRepo, userRepo);
  });

  describe('createPasswordPolicy', () => {
    it('throws UnauthorizedError when user not found or not tenant admin or tenant mismatch', async () => {
      (userRepo.getById as any).mockResolvedValue(null);
      await expect(
        service.createPasswordPolicy(basePayload, userId, tenantId),
      ).rejects.toBeInstanceOf(UnauthorizedError);

      // tenant mismatch
      (userRepo.getById as any).mockResolvedValue(
        makeUser({
          attributes: { tenantId: new UUID() },
          roles: [{ attributes: { name: 'Tenant Admin' } }],
        }),
      );
      await expect(
        service.createPasswordPolicy(basePayload, userId, tenantId),
      ).rejects.toBeInstanceOf(UnauthorizedError);

      // not tenant admin
      (userRepo.getById as any).mockResolvedValue(
        makeUser({ roles: [{ attributes: { name: 'Viewer' } }] }),
      );
      await expect(
        service.createPasswordPolicy(basePayload, userId, tenantId),
      ).rejects.toBeInstanceOf(UnauthorizedError);
    });

    it('throws BadValueError when maxLength < minLength', async () => {
      (userRepo.getById as any).mockResolvedValue(makeUser());
      const payload = { ...basePayload, maxLength: 8, minLength: 10 };
      await expect(service.createPasswordPolicy(payload, userId, tenantId)).rejects.toThrowError(
        BadValueError,
      );
    });

    it('throws BadValueError when enforceHistory but invalid historyCount', async () => {
      (userRepo.getById as any).mockResolvedValue(makeUser());
      const payload = { ...basePayload, historyCount: 1 };
      await expect(service.createPasswordPolicy(payload, userId, tenantId)).rejects.toThrowError(
        BadValueError,
      );
    });

    it('throws BadValueError when enableMaxAge but invalid maxAgeDays', async () => {
      (userRepo.getById as any).mockResolvedValue(makeUser());
      const payload = { ...basePayload, maxAgeDays: 0 };
      await expect(service.createPasswordPolicy(payload, userId, tenantId)).rejects.toThrowError(
        BadValueError,
      );
    });

    it('throws BadValueError when enableMinAge but invalid minAgeDays', async () => {
      (userRepo.getById as any).mockResolvedValue(makeUser());
      const payload = { ...basePayload, enableMinAge: true, minAgeDays: 0 };
      await expect(service.createPasswordPolicy(payload, userId, tenantId)).rejects.toThrowError(
        BadValueError,
      );
    });

    it('throws BadValueError when minAgeDays >= maxAgeDays', async () => {
      (userRepo.getById as any).mockResolvedValue(makeUser());
      const payload = { ...basePayload, enableMinAge: true, minAgeDays: 30, maxAgeDays: 30 };
      await expect(service.createPasswordPolicy(payload, userId, tenantId)).rejects.toThrowError(
        BadValueError,
      );
    });

    it('sets maxLength to minLength when not provided and saves', async () => {
      (userRepo.getById as any).mockResolvedValue(makeUser());
      const payload = { ...basePayload, maxLength: undefined as any };
      const expectedAttrs = {
        ...payload,
        maxLength: payload.minLength,
        tenantId: tenantId.attributes.value,
      };
      const saved = makePolicyEntity(expectedAttrs);
      (passwordRepo.save as any).mockResolvedValue(saved);

      const result = await service.createPasswordPolicy(payload as any, userId, tenantId);
      expect(passwordRepo.save).toHaveBeenCalledWith(expectedAttrs, userId);
      expect(result).toBe(saved);
    });

    it('passes through valid payload to repo.save', async () => {
      (userRepo.getById as any).mockResolvedValue(makeUser());
      const expectedAttrs = { ...basePayload, tenantId: tenantId.attributes.value };
      const saved = makePolicyEntity(expectedAttrs);
      (passwordRepo.save as any).mockResolvedValue(saved);

      const result = await service.createPasswordPolicy(basePayload, userId, tenantId);
      expect(passwordRepo.save).toHaveBeenCalledWith(expectedAttrs, userId);
      expect(result).toBe(saved);
    });
  });

  describe('getPasswordPoliciesByTenantId', () => {
    it('throws UnauthorizedError when requester invalid', async () => {
      (userRepo.getById as any).mockResolvedValue(null);
      await expect(service.getPasswordPoliciesByTenantId(tenantId, userId)).rejects.toBeInstanceOf(
        UnauthorizedError,
      );
    });

    it('returns policy when found', async () => {
      (userRepo.getById as any).mockResolvedValue(makeUser());
      const policy = makePolicyEntity({ ...basePayload, tenantId: tenantId.attributes.value });
      (passwordRepo.getByTenantId as any).mockResolvedValue(policy);

      const result = await service.getPasswordPoliciesByTenantId(tenantId, userId);
      expect(passwordRepo.getByTenantId).toHaveBeenCalledWith(tenantId);
      expect(result).toBe(policy);
    });

    it('returns null when not found', async () => {
      (userRepo.getById as any).mockResolvedValue(makeUser());
      (passwordRepo.getByTenantId as any).mockResolvedValue(null);

      const result = await service.getPasswordPoliciesByTenantId(tenantId, userId);
      expect(result).toBeNull();
    });
  });
});
