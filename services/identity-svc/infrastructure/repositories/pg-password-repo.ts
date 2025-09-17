import { sql, type Kysely } from 'kysely';
import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import { PasswordPolicy, type PasswordAttributes } from '@domain/entities/password-policy';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export class PgPasswordRepo implements IPasswordRepository {
  private readonly _client: Kysely<IdentityDatabase>;
  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async save(passwordPolicy: PasswordAttributes, userId: UUID): Promise<PasswordPolicy> {
    // Attempt atomic insert; relies on UNIQUE(tenantId)
    const newPolicy = await this._client
      .insertInto('identity.password_policies')
      .values({
        tenantId: passwordPolicy.tenantId,
        minLength: passwordPolicy.minLength,
        maxLength: passwordPolicy.maxLength,
        requireUppercase: passwordPolicy.requireUppercase,
        requireLowercase: passwordPolicy.requireLowercase,
        requireNumber: passwordPolicy.requireNumber,
        requireSpecialChar: passwordPolicy.requireSpecialChar,
        enforceHistory: passwordPolicy.enforceHistory,
        historyCount: passwordPolicy.historyCount,
        enableMaxAge: passwordPolicy.enableMaxAge,
        maxAgeDays: passwordPolicy.maxAgeDays,
        enableMinAge: passwordPolicy.enableMinAge,
        minAgeDays: passwordPolicy.minAgeDays,
        requireChangeOnFirstLogin: passwordPolicy.requireChangeOnFirstLogin,
        createdBy: userId.attributes.value,
        updatedBy: userId.attributes.value,
        createdAt: sql`NOW()`,
        updatedAt: sql`NOW()`,
      })
      .onConflict(oc => oc.column('tenantId').doNothing())
      .returningAll()
      .executeTakeFirst();

    if (!newPolicy) {
      // Conflict occurred: policy already exists for this tenant
      throw new BadValueError(
        'The password policy for your tenant already exists. Please update the policy if you want to change something.',
      );
    }

    return new PasswordPolicy(
      {
        tenantId: newPolicy.tenantId,
        minLength: newPolicy.minLength,
        maxLength: newPolicy.maxLength,
        requireUppercase: newPolicy.requireUppercase,
        requireLowercase: newPolicy.requireLowercase,
        requireNumber: newPolicy.requireNumber,
        requireSpecialChar: newPolicy.requireSpecialChar,
        enforceHistory: newPolicy.enforceHistory,
        historyCount: newPolicy.historyCount,
        enableMaxAge: newPolicy.enableMaxAge,
        maxAgeDays: newPolicy.maxAgeDays,
        enableMinAge: newPolicy.enableMinAge,
        minAgeDays: newPolicy.minAgeDays,
        requireChangeOnFirstLogin: newPolicy.requireChangeOnFirstLogin,
      },
      {
        id: new UUID(newPolicy.id),
        createdAt: new Date(newPolicy.createdAt),
        updatedAt: new Date(newPolicy.updatedAt),
        createdBy: new UUID(newPolicy.createdBy),
        updatedBy: new UUID(newPolicy.updatedBy),
      },
    );
  }

  async getByTenantId(tenantId: UUID): Promise<PasswordPolicy | null> {
    // Get the password policy by tenant ID
    const policy = await this._client
      .selectFrom('identity.password_policies')
      .where('tenantId', '=', tenantId.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (!policy) {
      return null;
    }

    return new PasswordPolicy(
      {
        tenantId: policy.tenantId,
        minLength: policy.minLength,
        maxLength: policy.maxLength,
        requireUppercase: policy.requireUppercase,
        requireLowercase: policy.requireLowercase,
        requireNumber: policy.requireNumber,
        requireSpecialChar: policy.requireSpecialChar,
        enforceHistory: policy.enforceHistory,
        historyCount: policy.historyCount,
        enableMaxAge: policy.enableMaxAge,
        maxAgeDays: policy.maxAgeDays,
        enableMinAge: policy.enableMinAge,
        minAgeDays: policy.minAgeDays,
        requireChangeOnFirstLogin: policy.requireChangeOnFirstLogin,
      },
      {
        id: new UUID(policy.id),
        createdAt: new Date(policy.createdAt),
        updatedAt: new Date(policy.updatedAt),
        createdBy: new UUID(policy.createdBy),
        updatedBy: new UUID(policy.updatedBy),
      },
    );
  }
}
