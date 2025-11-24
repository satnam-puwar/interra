import type { TenantLoginPolicy } from '@domain/entities/tenant-login-policy';

export interface LoginPolicyDTO {
  maxFailedAttempts: number | undefined;
  lockDuration: number | undefined;
  lockDurationUnit: string;
  userActionId: string | undefined;
}

export function transformLoginPolicyToDTO(policy: TenantLoginPolicy): LoginPolicyDTO {
  return {
    maxFailedAttempts: policy.maxFailedAttempts,
    lockDuration: policy.lockDuration,
    lockDurationUnit: policy.lockDurationUnit,
    userActionId: policy.userActionId,
  };
}
