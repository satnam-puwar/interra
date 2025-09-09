import { sql, type Kysely } from 'kysely';
import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import { PasswordPolicy, type PasswordAttributes } from '@domain/entities/password-policy';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PgPasswordRepo implements IPasswordRepository {
  private readonly _client: Kysely<IdentityDatabase>;
  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async save(passwordPolicy: PasswordAttributes, userId: UUID): Promise<PasswordPolicy> {
    // This method will save the password policy to the database if already exists. If not, it will create a new one.
    const existingPolicy = await this._client
      .selectFrom('identity.password_policies')
      .where('tenantId', '=', passwordPolicy.tenantId)
      .selectAll()
      .executeTakeFirst();

    // When we want to update the policy
    if (existingPolicy) {
      // Update existing policy
      const updatedPolicy = await this._client
        .updateTable('identity.password_policies')
        .set({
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
          updatedAt: sql`NOW()`,
        })
        .where('id', '=', existingPolicy.id)
        .returningAll()
        .executeTakeFirst();

      if (!updatedPolicy) {
        throw new Error('Failed to update password policy');
      }

      return new PasswordPolicy(
        {
          tenantId: updatedPolicy.tenantId,
          minLength: updatedPolicy.minLength,
          maxLength: updatedPolicy.maxLength,
          requireUppercase: updatedPolicy.requireUppercase,
          requireLowercase: updatedPolicy.requireLowercase,
          requireNumber: updatedPolicy.requireNumber,
          requireSpecialChar: updatedPolicy.requireSpecialChar,
          enforceHistory: updatedPolicy.enforceHistory,
          historyCount: updatedPolicy.historyCount,
          enableMaxAge: updatedPolicy.enableMaxAge,
          maxAgeDays: updatedPolicy.maxAgeDays,
          enableMinAge: updatedPolicy.enableMinAge,
          minAgeDays: updatedPolicy.minAgeDays,
          requireChangeOnFirstLogin: updatedPolicy.requireChangeOnFirstLogin,
        },
        {
          createdBy: new UUID(updatedPolicy.createdBy),
          updatedBy: new UUID(updatedPolicy.updatedBy),
        },
      );
    } else {
      // Insert new policy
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
        .returningAll()
        .executeTakeFirst();

      if (!newPolicy) {
        throw new Error('Failed to create password policy');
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
          createdBy: new UUID(newPolicy.createdBy),
          updatedBy: new UUID(newPolicy.updatedBy),
        },
      );
    }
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
      { createdBy: new UUID(policy.createdBy), updatedBy: new UUID(policy.updatedBy) },
    );
  }

  // Will be sent in the next PR
  //   async getById(id: UUID): Promise<PasswordPolicy | null> {
  //     // Get the password policy by its ID
  //     const policy = await this._client
  //       .selectFrom('identity.password_policies')
  //       .where('id', '=', id.attributes.value)
  //       .selectAll()
  //       .executeTakeFirst();

  //     if (!policy) {
  //       return null;
  //     }

  //     return new PasswordPolicy(
  //       {
  //         tenantId: policy.tenantId,
  //         minLength: policy.minLength,
  //         maxLength: policy.maxLength,
  //         requireUppercase: policy.requireUppercase,
  //         requireLowercase: policy.requireLowercase,
  //         requireNumber: policy.requireNumber,
  //         requireSpecialChar: policy.requireSpecialChar,
  //         enforceHistory: policy.enforceHistory,
  //         historyCount: policy.historyCount,
  //         enableMaxAge: policy.enableMaxAge,
  //         maxAgeDays: policy.maxAgeDays,
  //         enableMinAge: policy.enableMinAge,
  //         minAgeDays: policy.minAgeDays,
  //         requireChangeOnFirstLogin: policy.requireChangeOnFirstLogin,
  //       },
  //       { createdBy: new UUID(policy.createdBy), updatedBy: new UUID(policy.updatedBy) },
  //     );
  //   }
}
