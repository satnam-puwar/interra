import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LoginPolicyService } from './login-policy.service';
import type { IAuthorizationService } from '@intterra/authz';
import type { ILoginPolicyRepo } from '@domain/interfaces/login-policy-repo';
import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { UnauthorizedError, UniqueConstraintViolationError } from '@intterra/errors';
import { TenantLoginPolicy, type TenantLoginPolicyAttributes } from '@domain/entities/tenant-login-policy';
import { Tenant } from '@domain/entities/tenant';
import type { ITenantRepository } from '@domain/interfaces/tenant-repo';
import type { IOauth2Repository } from '@domain/interfaces/oauth2-repo';
import { createMockTenantRepository, createMockOauth2Repository } from 'tests/fixtures';
import type { ExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';
import type { ServiceConfig } from '@src/config';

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

const payload: TenantLoginPolicyAttributes = {
  tenantId,
  maxFailedAttempts: 5,
  lockConfiguration: {
    duration: 10,
    durationUnit: 'MINUTES',
  },
  loginPolicyName: 'default-policy-name',
  loginPolicyDescription: undefined,
};

const mockPolicy = TenantLoginPolicy.create(
  {
    tenantId,
    maxFailedAttempts: 5,
    lockConfiguration: {
      duration: 10,
      durationUnit: 'MINUTES',
    },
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
let mockConfig: ServiceConfig;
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
  // Mock updateFailedAuthConfig
  (externalAuthRepository.updateFailedAuthConfig as any).mockResolvedValue(undefined);

  // Mock config with pre-configured user action ID
  mockConfig = {
    userActionId: 'pre-configured-action-id',
  } as ServiceConfig;

  service = new LoginPolicyService(authz, repo, tenantRepository, externalAuthRepository, mockConfig);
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
    it('creates new login policy using pre-configured user action', async () => {
      // Mock getLoginPolicy to return null (no policy exists)
      (repo.getLoginPolicy as any).mockResolvedValueOnce(null);

      // Mock save to return a policy matching the request
      const savedPolicy = TenantLoginPolicy.create(
        {
          tenantId,
          maxFailedAttempts: payload.maxFailedAttempts,
          lockConfiguration: payload.lockConfiguration,
          loginPolicyName: payload.loginPolicyName,
          loginPolicyDescription: payload.loginPolicyDescription,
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

      // Should NOT create a new user action (uses pre-configured one from env)
      expect(externalAuthRepository.createUserAction).not.toHaveBeenCalled();

      // Should use pre-configured user action ID from config
      expect(externalAuthRepository.updateFailedAuthConfig).toHaveBeenCalledWith({
        tenantExternalAuthId: externalAuthId.attributes.value,
        userActionId: 'pre-configured-action-id',
        lockConfiguration: payload.lockConfiguration,
        maxFailedAttempts: payload.maxFailedAttempts,
      });
      expect(repo.save).toHaveBeenCalled();
      expect(result).toBeInstanceOf(TenantLoginPolicy);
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
