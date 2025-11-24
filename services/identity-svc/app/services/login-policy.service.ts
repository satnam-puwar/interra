import type { IAuthorizationService } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type { ILoginPolicyRepo } from '@domain/interfaces/login-policy-repo';
import type { SetLoginPolicyRequest, ILoginPolicyService } from '@domain/interfaces/login-policy-service';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { TenantLoginPolicy } from '@domain/entities/tenant-login-policy';
import { UniqueConstraintViolationError, NotFoundError, BadValueError } from '@intterra/errors';
import type { ITenantService } from '@domain/interfaces/tenant-service';
import type { IOauth2Repository } from '@domain/interfaces/oauth2-repo';
import { getExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';

export class LoginPolicyService implements ILoginPolicyService {
  private readonly config = getExternalauthConfig();

  constructor(
    private readonly authz: IAuthorizationService,
    private readonly loginPolicyRepo: ILoginPolicyRepo,
    private readonly tenantService: ITenantService,
    private readonly externalAuthRepository: IOauth2Repository,
  ) {}

  async getLoginPolicy(principal: Principal, tenantId: UUID): Promise<TenantLoginPolicy> {
    await this.authz.enforceOrThrow(principal, 'login-policy:get', {
      kind: 'login-policy',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}`,
    });
    const result = await this.loginPolicyRepo.getLoginPolicy(tenantId);
    return result;
  }

  async setLoginPolicy(principal: Principal, payload: SetLoginPolicyRequest): Promise<TenantLoginPolicy> {
    await this.authz.enforceOrThrow(principal, 'login-policy:create', {
      kind: 'login-policy',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${payload.tenantId.attributes.value}`,
    });

    // Verify no policy exists
    const existingPolicy = await this.loginPolicyRepo.getLoginPolicy(payload.tenantId).catch((error: unknown) => {
      if (error instanceof NotFoundError) return null;
      throw error;
    });
    if (existingPolicy !== null) {
      throw new UniqueConstraintViolationError('Login policy already exists for this tenant');
    }

    // Get tenant to retrieve external auth ID
    const tenant = await this.tenantService.getTenantById(payload.tenantId.attributes.value);
    if (!tenant?.attributes.externalAuthId) {
      throw new NotFoundError(`External Auth Tenant ID not found for tenant ${payload.tenantId.attributes.value}`);
    }

    const tenantExternalAuthId = tenant.attributes.externalAuthId.attributes.value;

    // Create new policy entity
    const policy = TenantLoginPolicy.create(
      {
        tenantId: payload.tenantId,
        userActionId: undefined,
        maxFailedAttempts: payload.maxFailedAttempts,
        lockDuration: payload.lockDuration,
        lockDurationUnit: payload.lockDurationUnit,
        loginPolicyName: payload.loginPolicyName,
        loginPolicyDescription: payload.loginPolicyDescription ?? undefined,
      },
      {
        createdBy: principal.userId,
        updatedBy: principal.userId,
      },
    );

    // Check if existing policy has userActionId (shouldn't happen due to check above, but handle edge case)
    const existingPolicyWithAction = await this.loginPolicyRepo
      .getLoginPolicy(payload.tenantId)
      .catch((error: unknown) => {
        if (error instanceof NotFoundError) return null;
        throw error;
      });
    const existingUserActionId = existingPolicyWithAction?.userActionId;

    let userActionId: string;

    if (existingUserActionId !== undefined && existingUserActionId !== null) {
      // Update existing user action configuration in FusionAuth
      userActionId = existingUserActionId;
      await this.externalAuthRepository.updateFailedAuthConfig({
        tenantExternalAuthId,
        userActionId,
        lockDuration: payload.lockDuration,
        lockDurationUnit: payload.lockDurationUnit,
        maxFailedAttempts: payload.maxFailedAttempts,
      });
    } else {
      // Create new user action in FusionAuth
      if (!payload.loginPolicyName || payload.loginPolicyName.trim() === '') {
        throw new BadValueError('Login policy name is required when creating a new policy');
      }

      const { userActionId: newUserActionId } = await this.externalAuthRepository.createUserAction({
        name: payload.loginPolicyName,
        description: payload.loginPolicyDescription ?? null,
        allowManualApplication: true,
        preventLogin: true,
        temporal: true,
        userEmailingEnabled: true,
        cancelEmailTemplateId: this.config.accountLockCancelEmailTemplateId,
        endEmailTemplateId: this.config.accountLockEndEmailTemplateId,
        modifyEmailTemplateId: this.config.accountLockModifyEmailTemplateId,
        startEmailTemplateId: this.config.accountLockStartEmailTemplateId,
        tenantExternalAuthId,
      });

      userActionId = newUserActionId;

      // Update tenant failed auth config in FusionAuth
      await this.externalAuthRepository.updateFailedAuthConfig({
        tenantExternalAuthId,
        userActionId,
        lockDuration: payload.lockDuration,
        lockDurationUnit: payload.lockDurationUnit,
        maxFailedAttempts: payload.maxFailedAttempts,
      });
    }

    // Set userActionId on policy entity
    policy.setUserActionId(userActionId, principal.userId);

    // Save policy to database
    return await this.loginPolicyRepo.save(policy);
  }
}
