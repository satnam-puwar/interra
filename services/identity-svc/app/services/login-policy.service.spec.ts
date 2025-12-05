import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LoginPolicyService } from './login-policy.service';
import type { IAuthorizationService } from '@intterra/authz';
import type { ILoginPolicyRepo } from '@domain/interfaces/login-policy-repo';
import type { SetLoginPolicyRequest } from '@domain/interfaces/login-policy-service';
import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { UnauthorizedError, UniqueConstraintViolationError } from '@intterra/errors';
import { TenantLoginPolicy } from '@domain/entities/tenant-login-policy';
import { Tenant } from '@domain/entities/tenant';
import type { ITenantRepository } from '@domain/interfaces/tenant-repo';
import type { IOauth2Repository } from '@domain/interfaces/oauth2-repo';
import { createMockTenantRepository, createMockOauth2Repository } from 'tests/fixtures';
import type { ExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';

// Use hoisted mock to avoid initialization order issues
const hoisted = vi.hoisted(() => ({
  mockGetExternalauthConfig: vi.fn(
    (): ExternalauthConfig => ({
      baseUrl: 'https://externalauth.local',
      clientId: 'client-id',
      clientSecret: 'client-secret',
      redirectUri: 'https://app.local/callback',
      apiKey: 'test-api-key',
      superKey: 'test-super-key',
      magicLoginTemplateId: 'tmpl-123',
      passwordResetTemplateId: null,
      accountLockStartEmailTemplateId: 'start-tmpl',
      accountLockEndEmailTemplateId: 'end-tmpl',
      accountLockModifyEmailTemplateId: 'modify-tmpl',
      accountLockCancelEmailTemplateId: 'cancel-tmpl',
    }),
  ),
}));

vi.mock('@infrastructure/oauth2/oauth2-config', () => ({
  getExternalauthConfig: hoisted.mockGetExternalauthConfig,
}));

const principal: Principal = {
  authenticated: true,
  userId: new UUID(),
  tenantId: new UUID(),
};

const tenantId = new UUID();
const actorId = new UUID();
const externalAuthId = new UUID();

// Create a mock tenant with externalAuthId
const mockTenant = Tenant.create(
  {
    name: 'Test Tenant',
    contactEmail: 'test@example.com',
    externalAuthId: externalAuthId.attributes.value,
  },
  actorId,
  actorId,
);

const payload: SetLoginPolicyRequest = {
  tenantId,
  maxFailedAttempts: 5,
  lockDuration: 10,
  lockDurationUnit: 'MINUTES',
  loginPolicyName: 'default-policy-name',
  loginPolicyDescription: undefined,
};

const mockPolicy = TenantLoginPolicy.create(
  {
    tenantId,
    userActionId: 'action-id',
    maxFailedAttempts: 5,
    lockDuration: 10,
    lockDurationUnit: 'MINUTES',
    loginPolicyName: 'default-policy-name',
    loginPolicyDescription: undefined,
  },
  {
    id: tenantId,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: actorId,
    updatedBy: actorId,
  },
);

let authz: IAuthorizationService;
let repo: ILoginPolicyRepo;
let tenantRepository: ITenantRepository;
let externalAuthRepository: IOauth2Repository;
let service: LoginPolicyService;

beforeEach(() => {
  authz = {
    enforceOrThrow: vi.fn().mockResolvedValue(undefined),
  } as any;
  repo = {
    getLoginPolicy: vi.fn().mockResolvedValue(mockPolicy),
    save: vi.fn().mockResolvedValue(mockPolicy),
  } as any;
  tenantRepository = createMockTenantRepository();
  // Mock getById to return a tenant with externalAuthId
  (tenantRepository.getById as any).mockResolvedValue(mockTenant);
  externalAuthRepository = createMockOauth2Repository();
  // Mock createUserAction and updateFailedAuthConfig
  (externalAuthRepository.createUserAction as any).mockResolvedValue({
    userActionId: 'new-action-id',
  });
  (externalAuthRepository.updateFailedAuthConfig as any).mockResolvedValue(undefined);
  service = new LoginPolicyService(authz, repo, tenantRepository, externalAuthRepository);
});

describe('LoginPolicyService', () => {
  describe('getLoginPolicy', () => {
    it('calls enforceOrThrow and returns repo result', async () => {
      const result = await service.getLoginPolicy(principal, tenantId);
      expect(authz.enforceOrThrow).toHaveBeenCalledWith(principal, 'login-policy:get', expect.any(Object));
      expect(repo.getLoginPolicy).toHaveBeenCalledWith(tenantId);
      expect(result).toEqual(mockPolicy);
    });
  });

  describe('setLoginPolicy', () => {
    it('calls enforceOrThrow and creates new login policy when none exists', async () => {
      // Mock getLoginPolicy to return null (no policy exists)
      // Note: The interface says it returns TenantLoginPolicy, but in tests we can mock it to return null
      // to simulate the "no policy exists" case without throwing an error
      (repo.getLoginPolicy as any).mockResolvedValueOnce(null);

      // Mock save to return a policy with the userActionId that was set by the service
      const savedPolicy = TenantLoginPolicy.create(
        {
          tenantId,
          userActionId: 'new-action-id',
          maxFailedAttempts: payload.maxFailedAttempts,
          lockDuration: payload.lockDuration,
          lockDurationUnit: payload.lockDurationUnit,
          loginPolicyName: payload.loginPolicyName,
          loginPolicyDescription: payload.loginPolicyDescription === null ? undefined : payload.loginPolicyDescription,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: principal.userId,
          updatedBy: principal.userId,
        },
      );
      (repo.save as any).mockResolvedValueOnce(savedPolicy);

      const result = await service.setLoginPolicy(principal, payload);
      expect(authz.enforceOrThrow).toHaveBeenCalledWith(principal, 'login-policy:create', expect.any(Object));
      expect(repo.getLoginPolicy).toHaveBeenCalledWith(tenantId);
      expect(externalAuthRepository.createUserAction).toHaveBeenCalled();
      expect(externalAuthRepository.updateFailedAuthConfig).toHaveBeenCalled();
      expect(repo.save).toHaveBeenCalled();
      expect(result).toBeInstanceOf(TenantLoginPolicy);
      expect(result.userActionId).toBe('new-action-id');
    });

    it('throws UniqueConstraintViolationError when policy already exists', async () => {
      // Mock getLoginPolicy to return existing policy
      (repo.getLoginPolicy as any).mockResolvedValueOnce(mockPolicy);

      // After removing the try/catch wrapper, domain errors propagate unchanged
      await expect(service.setLoginPolicy(principal, payload)).rejects.toBeInstanceOf(UniqueConstraintViolationError);
      expect(authz.enforceOrThrow).toHaveBeenCalledWith(principal, 'login-policy:create', expect.any(Object));
      expect(repo.getLoginPolicy).toHaveBeenCalledWith(tenantId);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('authorization failures', () => {
    it('getLoginPolicy throws if not authorized', async () => {
      (authz.enforceOrThrow as any).mockRejectedValueOnce(new UnauthorizedError('login-policy:get'));
      await expect(service.getLoginPolicy(principal, tenantId)).rejects.toBeInstanceOf(UnauthorizedError);
    });
    it('setLoginPolicy throws if not authorized', async () => {
      (authz.enforceOrThrow as any).mockRejectedValueOnce(new UnauthorizedError('login-policy:create'));
      await expect(service.setLoginPolicy(principal, payload)).rejects.toBeInstanceOf(UnauthorizedError);
    });
  });
});
