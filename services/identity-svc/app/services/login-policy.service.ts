import type { IAuthorizationService } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type { ILoginPolicyRepo } from '@domain/interfaces/login-policy-repo';
import type { ILoginPolicyService, UpdateLoginPolicyPayload } from '@domain/interfaces/login-policy-service';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { TenantLoginPolicyAttributes } from '@domain/entities/tenant-login-policy';
import { TenantLoginPolicy } from '@domain/entities/tenant-login-policy';
import { UniqueConstraintViolationError, NotFoundError } from '@intterra/errors';
import type { ITenantRepository } from '@domain/interfaces/tenant-repo';
import type { IOauth2Repository } from '@domain/interfaces/oauth2-repo';
import type { ServiceConfig } from '@src/config';

export class LoginPolicyService implements ILoginPolicyService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly loginPolicyRepo: ILoginPolicyRepo,
    private readonly tenantRepository: ITenantRepository,
    private readonly externalAuthRepository: IOauth2Repository,
    private readonly config: ServiceConfig,
  ) {}

  async getLoginPolicy(principal: Principal, tenantId: UUID): Promise<TenantLoginPolicy> {
    await this.authz.enforceOrThrow(principal, 'login-policy:get', {
      kind: 'login-policy',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}`,
    });
    const result = await this.loginPolicyRepo.getLoginPolicy(tenantId);
    if (result === null) {
      throw new NotFoundError('No existing login policy found for tenant');
    }
    return result;
  }

  async setLoginPolicy(principal: Principal, payload: TenantLoginPolicyAttributes): Promise<TenantLoginPolicy> {
    await this.authz.enforceOrThrow(principal, 'login-policy:create', {
      kind: 'login-policy',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${payload.tenantId.attributes.value}`,
    });
    // Verify no policy exists
    const existingPolicy = await this.loginPolicyRepo.getLoginPolicy(payload.tenantId);
    if (existingPolicy !== null) {
      throw new UniqueConstraintViolationError('Login policy already exists for this tenant');
    }

    // Get tenant to retrieve external auth ID
    const tenant = await this.tenantRepository.getById(payload.tenantId);
    const externalAuthId = tenant?.attributes.externalAuthId;
    if (externalAuthId === null || externalAuthId === undefined || externalAuthId === '') {
      throw new NotFoundError(`External Auth Tenant ID not found for tenant ${payload.tenantId.attributes.value}`);
    }

    const tenantExternalAuthId = externalAuthId;

    // Create new policy entity
    const policy = TenantLoginPolicy.create(
      {
        tenantId: payload.tenantId,
        maxFailedAttempts: payload.maxFailedAttempts,
        lockConfiguration: payload.lockConfiguration,
        loginPolicyName: payload.loginPolicyName,
        loginPolicyDescription: payload.loginPolicyDescription ?? undefined,
      },
      {
        createdBy: principal.userId,
        updatedBy: principal.userId,
      },
    );

    // Use the pre-configured user action ID from environment
    // This user action is created once in FusionAuth and shared across all tenants
    const { userActionId } = this.config;

    // Update tenant failed auth config in FusionAuth with the shared user action
    await this.externalAuthRepository.updateFailedAuthConfig({
      tenantExternalAuthId,
      userActionId,
      lockConfiguration: payload.lockConfiguration,
      maxFailedAttempts: payload.maxFailedAttempts,
    });

    // Save policy to database
    return await this.loginPolicyRepo.save(policy);
  }

  async updateLoginPolicy(principal: Principal, payload: UpdateLoginPolicyPayload): Promise<TenantLoginPolicy> {
    await this.authz.enforceOrThrow(principal, 'login-policy:update', {
      kind: 'login-policy',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${payload.tenantId.attributes.value}`,
    });

    // Get existing policy
    const policy = await this.loginPolicyRepo.getLoginPolicy(payload.tenantId);
    if (policy === null) {
      throw new NotFoundError('No existing login policy found for tenant');
    }

    // Get tenant to retrieve external auth ID
    const tenant = await this.tenantRepository.getById(payload.tenantId);
    const externalAuthId = tenant?.attributes.externalAuthId;
    if (externalAuthId === null || externalAuthId === undefined || externalAuthId === '') {
      throw new NotFoundError(`External Auth Tenant ID not found for tenant ${payload.tenantId.attributes.value}`);
    }

    const tenantExternalAuthId = externalAuthId;

    // Update policy using entity method (this uses touch() for audit fields)
    const updateOptions: {
      loginPolicyName?: string;
      loginPolicyDescription?: string;
    } = {};
    if (payload.loginPolicyName !== undefined) {
      updateOptions.loginPolicyName = payload.loginPolicyName;
    }
    if (payload.loginPolicyDescription !== undefined) {
      updateOptions.loginPolicyDescription = payload.loginPolicyDescription;
    }
    policy.updatePolicy(payload.maxFailedAttempts, payload.lockConfiguration, principal.userId, updateOptions);

    // Use the pre-configured user action ID from environment
    const { userActionId } = this.config;

    // Update tenant failed auth config in FusionAuth with the shared user action
    await this.externalAuthRepository.updateFailedAuthConfig({
      tenantExternalAuthId,
      userActionId,
      lockConfiguration: payload.lockConfiguration,
      maxFailedAttempts: payload.maxFailedAttempts,
    });

    // Save updated policy to database
    return await this.loginPolicyRepo.save(policy);
  }
}
