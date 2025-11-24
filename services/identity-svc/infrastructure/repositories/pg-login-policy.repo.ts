import type { ILoginPolicyRepo } from '@domain/interfaces/login-policy-repo';
import type { IdentityDatabase } from '@infrastructure/database/database';
import type { Kysely, Selectable } from 'kysely';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import { TenantLoginPolicy } from '@domain/entities/tenant-login-policy';

function reconstructLoginPolicy(
  policyData: Selectable<IdentityDatabase['identity.tenant_login_policy']>,
): TenantLoginPolicy {
  const lockDurationUnit = policyData.lockDurationUnit ?? 'MINUTES';
  // Validate it's one of the valid values
  const validUnits: Array<'MINUTES' | 'HOURS' | 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS'> = [
    'MINUTES',
    'HOURS',
    'DAYS',
    'WEEKS',
    'MONTHS',
    'YEARS',
  ] as const;

  if (!validUnits.includes(lockDurationUnit)) {
    throw new Error(`Invalid lockDurationUnit: ${lockDurationUnit}`);
  }

  return TenantLoginPolicy.create(
    {
      tenantId: new UUID(policyData.tenantId),
      userActionId: policyData.userActionId,
      maxFailedAttempts: policyData.maxFailedAttempts,
      lockDuration: policyData.lockDuration,
      lockDurationUnit: lockDurationUnit as 'MINUTES' | 'HOURS' | 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS',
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

  async getLoginPolicy(tenantId: UUID): Promise<TenantLoginPolicy> {
    const policyData = await this._client
      .selectFrom('identity.tenant_login_policy')
      .selectAll()
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirst();

    if (policyData === null || policyData === undefined) {
      throw new NotFoundError('No existing login policy found for tenant');
    }

    return reconstructLoginPolicy(policyData);
  }

  async save(policy: TenantLoginPolicy): Promise<TenantLoginPolicy> {
    const savedPolicy = await this._client
      .insertInto('identity.tenant_login_policy')
      .values({
        id: policy.id.attributes.value,
        tenantId: policy.tenantId.attributes.value,
        userActionId: policy.userActionId,
        maxFailedAttempts: policy.maxFailedAttempts,
        lockDuration: policy.lockDuration,
        lockDurationUnit: policy.lockDurationUnit,
        loginPolicyName: policy.loginPolicyName,
        loginPolicyDescription: policy.loginPolicyDescription,
        createdBy: policy.createdBy.attributes.value,
        updatedBy: policy.updatedBy.attributes.value,
      })
      .onConflict(oc =>
        oc.columns(['tenantId']).doUpdateSet({
          userActionId: policy.userActionId,
          maxFailedAttempts: policy.maxFailedAttempts,
          lockDuration: policy.lockDuration,
          lockDurationUnit: policy.lockDurationUnit,
          loginPolicyName: policy.loginPolicyName,
          loginPolicyDescription: policy.loginPolicyDescription,
          updatedBy: policy.updatedBy.attributes.value,
          updatedAt: new Date(),
        }),
      )
      .returning([
        'id',
        'tenantId',
        'userActionId',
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

    if (savedPolicy === null || savedPolicy === undefined) {
      throw new NotFoundError('Failed to save login policy');
    }

    return reconstructLoginPolicy(savedPolicy);
  }
}
