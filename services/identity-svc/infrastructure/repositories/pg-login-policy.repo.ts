import type { ILoginPolicyRepo } from '@domain/interfaces/login-policy-repo';
import type { IdentityDatabase } from '@infrastructure/database/database';
import type { Kysely, Selectable } from 'kysely';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import { TenantLoginPolicy } from '@domain/entities/tenant-login-policy';

function reconstructLoginPolicy(
  policyData: Selectable<IdentityDatabase['identity.tenant_login_policy']>,
): TenantLoginPolicy {
  return TenantLoginPolicy.create(
    {
      tenantId: new UUID(policyData.tenantId),
      maxFailedAttempts: policyData.maxFailedAttempts,
      lockConfiguration: {
        duration: policyData.lockDuration,
        durationUnit: policyData.lockDurationUnit,
      },
      loginPolicyName: policyData.loginPolicyName,
      loginPolicyDescription: policyData.loginPolicyDescription,
    },
    {
      id: new UUID(policyData.id),
      createdAt: policyData.createdAt,
      updatedAt: policyData.updatedAt,
      createdBy: new UUID(policyData.createdBy),
      updatedBy: new UUID(policyData.updatedBy),
    },
  );
}

export class PgLoginPolicyRepo implements ILoginPolicyRepo {
  constructor(private readonly _client: Kysely<IdentityDatabase>) {}

  async getLoginPolicy(tenantId: UUID): Promise<TenantLoginPolicy | null> {
    const policyData = await this._client
      .selectFrom('identity.tenant_login_policy')
      .selectAll()
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirst();

    return policyData ? reconstructLoginPolicy(policyData) : null;
  }

  async save(policy: TenantLoginPolicy): Promise<TenantLoginPolicy> {
    const savedPolicy = await this._client
      .insertInto('identity.tenant_login_policy')
      .values({
        id: policy.id.attributes.value,
        tenantId: policy.tenantId.attributes.value,
        maxFailedAttempts: policy.maxFailedAttempts,
        lockDuration: policy.lockConfiguration.duration,
        lockDurationUnit: policy.lockConfiguration.durationUnit,
        loginPolicyName: policy.loginPolicyName,
        loginPolicyDescription: policy.loginPolicyDescription,
        createdBy: policy.createdBy.attributes.value,
        updatedBy: policy.updatedBy.attributes.value,
      })
      .onConflict(oc =>
        oc.columns(['tenantId']).doUpdateSet({
          maxFailedAttempts: policy.maxFailedAttempts,
          lockDuration: policy.lockConfiguration.duration,
          lockDurationUnit: policy.lockConfiguration.durationUnit,
          loginPolicyName: policy.loginPolicyName,
          loginPolicyDescription: policy.loginPolicyDescription,
          updatedBy: policy.updatedBy.attributes.value,
          updatedAt: new Date(),
        }),
      )
      .returning([
        'id',
        'tenantId',
        'maxFailedAttempts',
        'lockDuration',
        'lockDurationUnit',
        'loginPolicyName',
        'loginPolicyDescription',
        'createdAt',
        'updatedAt',
        'createdBy',
        'updatedBy',
      ])
      .executeTakeFirst();

    if (!savedPolicy) {
      throw new NotFoundError('Failed to save login policy');
    }

    return reconstructLoginPolicy(savedPolicy);
  }
}
