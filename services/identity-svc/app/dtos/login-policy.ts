import type { TenantLoginPolicy, TenantLoginPolicyAttributes } from '@domain/entities/tenant-login-policy';

export type LoginPolicyDTO = {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: Omit<TenantLoginPolicyAttributes, 'tenantId'> & { tenantId: string };
};

export function transformLoginPolicyToDTO(policy: TenantLoginPolicy): LoginPolicyDTO {
  return {
    id: policy.id.attributes.value,
    createdAt: policy.createdAt.toISOString(),
    updatedAt: policy.updatedAt.toISOString(),
    createdBy: policy.createdBy.attributes.value,
    updatedBy: policy.updatedBy.attributes.value,
    attributes: {
      tenantId: policy.attributes.tenantId.attributes.value,
      maxFailedAttempts: policy.attributes.maxFailedAttempts,
      lockConfiguration: policy.attributes.lockConfiguration,
      loginPolicyName: policy.attributes.loginPolicyName,
      loginPolicyDescription: policy.attributes.loginPolicyDescription,
    },
  };
}
