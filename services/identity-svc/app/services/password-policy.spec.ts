import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PasswordPolicyService } from './password-policy';
import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import type { ITenantRepository } from '@domain/interfaces/tenant-repo';
import type { IOauth2Repository } from '@domain/interfaces';
import type { UpdatePasswordPolicyPayload } from '@domain/interfaces/password-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import {
  createMockPasswordPolicyRepository,
  createMockTenantRepository,
  createMockOauth2Repository,
} from 'tests/fixtures';

// Helper to build a valid base payload which individual tests can override
function buildPayload(overrides: Partial<UpdatePasswordPolicyPayload> = {}): UpdatePasswordPolicyPayload {
  return {
    id: new UUID().attributes.value,
    minLength: 8,
    maxLength: 12,
    requireUppercase: true,
    requireLowercase: true,
    requireNumber: true,
    requireSpecialChar: true,
    history: { enabled: true, count: 5 },
    maxAge: { enabled: true, days: 90 },
    minAge: { enabled: true, days: 30 },
    requireChangeOnFirstLogin: false,
    ...overrides,
  } as UpdatePasswordPolicyPayload; // cast since nested partials
}

describe('PasswordPolicyService', () => {
  let repo: IPasswordRepository;
  let tenantRepo: ITenantRepository;
  let externalAuthRepo: IOauth2Repository;
  let authz: { enforceOrThrow: ReturnType<typeof vi.fn> };
  let service: PasswordPolicyService;
  let principal: Principal;
  let tenantId: UUID;

  beforeEach(() => {
    repo = createMockPasswordPolicyRepository();
    tenantRepo = createMockTenantRepository();
    externalAuthRepo = createMockOauth2Repository();
    authz = { enforceOrThrow: vi.fn().mockResolvedValue(undefined) };
    service = new PasswordPolicyService(repo, tenantRepo, externalAuthRepo, authz as any);
    principal = {
      authenticated: true,
      userId: new UUID(),
      tenantId: new UUID(),
    };
    tenantId = new UUID();
  });

  describe('updatePasswordPolicy', () => {
    it('creates a password policy (with explicit values) when none exists', async () => {
      (repo.save as any).mockImplementation((attrs: any) => ({ attributes: attrs }));

      // Mock tenant repository to return a tenant with externalAuthId
      (tenantRepo.getById as any).mockResolvedValue({
        id: tenantId,
        attributes: {
          externalAuthId: new UUID().attributes.value,
          name: 'Test Tenant',
        },
      });

      // Mock external auth repository
      (externalAuthRepo.updateExternalTenantPasswordPolicy as any).mockResolvedValue(undefined);

      const payload = buildPayload();

      const result = await service.updatePasswordPolicy(payload, principal, tenantId);

      expect(authz.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'password-policy:update',
        expect.objectContaining({
          kind: 'tenant',
          tenant: tenantId,
          uri: `tenant/${tenantId.attributes.value}/tenant`,
        }),
      );
      expect(repo.save).toHaveBeenCalled();
      // Check attributes passed to repo.save
      const [[savedAttrs]] = (repo.save as any).mock.calls;
      expect(savedAttrs.minLength).toBe(payload.minLength);
      expect(savedAttrs.maxLength).toBe(payload.maxLength);
      expect(savedAttrs.history.enabled).toBe(true);
      expect(savedAttrs.history.count).toBe(5);
      expect(savedAttrs.maxAge.enabled).toBe(true);
      expect(savedAttrs.maxAge.days).toBe(90);
      expect(savedAttrs.minAge.enabled).toBe(true);
      expect(savedAttrs.minAge.days).toBe(30);
      expect(result.attributes.minLength).toBe(8);
    });

    it('applies defaults when optional fields omitted and disabled features zero out related values', async () => {
      (repo.save as any).mockImplementation((attrs: any) => ({ attributes: attrs }));

      // Mock tenant repository to return a tenant with externalAuthId
      (tenantRepo.getById as any).mockResolvedValue({
        id: tenantId,
        attributes: {
          externalAuthId: new UUID().attributes.value,
          name: 'Test Tenant',
        },
      });

      // Mock external auth repository
      (externalAuthRepo.updateExternalTenantPasswordPolicy as any).mockResolvedValue(undefined);

      const payload = buildPayload({
        maxLength: undefined as any, // will be set to a safe default > minLength by service
        history: { enabled: false, count: 10 }, // count should be forced to 0
        maxAge: { enabled: false, days: 45 }, // days -> 0
        minAge: { enabled: false, days: 15 }, // days -> 0
      });

      await service.updatePasswordPolicy(payload, principal, tenantId);
      const [[savedAttrs]] = (repo.save as any).mock.calls;
      // maxLength should be Math.max(minLength + 1, 256)
      expect(savedAttrs.maxLength).toBeGreaterThan(payload.minLength);
      expect(savedAttrs.maxLength).toBe(Math.max(payload.minLength + 1, 256));
      expect(savedAttrs.history.enabled).toBe(false);
      expect(savedAttrs.history.count).toBeUndefined();
      expect(savedAttrs.maxAge.enabled).toBe(false);
      expect(savedAttrs.maxAge.days).toBeUndefined();
      expect(savedAttrs.minAge.enabled).toBe(false);
      expect(savedAttrs.minAge.days).toBeUndefined();
    });

    it('throws if maxLength < minLength', async () => {
      const payload = buildPayload({ minLength: 10, maxLength: 8 });
      await expect(service.updatePasswordPolicy(payload, principal, tenantId)).rejects.toThrow(/maximum length/i);
    });

    it('throws if maxLength equals minLength', async () => {
      const payload = buildPayload({ minLength: 10, maxLength: 10 });
      await expect(service.updatePasswordPolicy(payload, principal, tenantId)).rejects.toThrow(/maximum length/i);
    });

    it('throws if history is enabled but count missing or < 1', async () => {
      const payload = buildPayload({ history: { enabled: true, count: 0 } });
      await expect(service.updatePasswordPolicy(payload, principal, tenantId)).rejects.toThrow(
        /history count should be greater than 1/i,
      );
    });

    it('throws if maxAge enabled but days < 1', async () => {
      const payload = buildPayload({ maxAge: { enabled: true, days: 0 } });
      await expect(service.updatePasswordPolicy(payload, principal, tenantId)).rejects.toThrow(
        /maximum password age must be at least 1 day/i,
      );
    });

    it('throws if minAge enabled but days < 1', async () => {
      const payload = buildPayload({ minAge: { enabled: true, days: 0 } });
      await expect(service.updatePasswordPolicy(payload, principal, tenantId)).rejects.toThrow(
        /minimum password age must be at least 1 day/i,
      );
    });

    it('throws if minAge.days >= maxAge.days when both provided', async () => {
      const payload = buildPayload({
        maxAge: { enabled: true, days: 30 },
        minAge: { enabled: true, days: 30 },
      });
      await expect(service.updatePasswordPolicy(payload, principal, tenantId)).rejects.toThrow(
        /maximum validity days/i,
      );
    });
  });

  describe('getPasswordPoliciesByTenantId', () => {
    it('returns null when none exists', async () => {
      (repo.getByTenantId as any).mockResolvedValue(null);
      const result = await service.getPasswordPoliciesByTenantId(tenantId, principal);
      expect(result).toBeNull();
      expect(authz.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'tenant:read',
        expect.objectContaining({
          kind: 'tenant',
          tenant: tenantId,
          service: 'identity',
          uri: `tenant/${tenantId.attributes.value}/tenant`,
        }),
      );
      expect(repo.getByTenantId).toHaveBeenCalledWith(tenantId);
    });

    it('returns policy when exists', async () => {
      const fakePolicy = { attributes: { minLength: 10 } } as any;
      (repo.getByTenantId as any).mockResolvedValue(fakePolicy);
      const result = await service.getPasswordPoliciesByTenantId(tenantId, principal);
      expect(result).toBe(fakePolicy);
      expect(authz.enforceOrThrow).toHaveBeenCalled();
      expect(repo.getByTenantId).toHaveBeenCalledWith(tenantId);
    });
  });
});
