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

  async save(passwordPolicy: PasswordAttributes, userId: UUID, id?: UUID): Promise<PasswordPolicy> {
    // If id is provided, update the existing policy
    if (id) {
      const policyDetails = await this.getByTenantId(new UUID(passwordPolicy.tenantId));
      if (policyDetails && policyDetails.id?.attributes.value !== id.attributes.value) {
        throw new BadValueError(`Tenant ID and Policy ID do not match.`);
      }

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
          updatedBy: userId.attributes.value,
          updatedAt: sql`NOW()`,
        })
        .where('id', '=', id.attributes.value)
        .returningAll()
        .executeTakeFirst();

      // If no rows were updated, throw an error
      if (!updatedPolicy) {
        throw new BadValueError(`Password policy could not be updated.`);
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
          id: new UUID(updatedPolicy.id),
          createdAt: new Date(updatedPolicy.createdAt),
          updatedAt: new Date(updatedPolicy.updatedAt),
          createdBy: new UUID(updatedPolicy.createdBy),
          updatedBy: new UUID(updatedPolicy.updatedBy),
        },
      );
    } else {
      // Insert new policy
      try {
        const policy = await this._client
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

        if (!policy) {
          // handling the on conflict scenario where tenantId is unique
          throw new BadValueError(
            `Failed to create password policy for tenant ${passwordPolicy.tenantId}.`,
          );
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
      } catch (error: unknown) {
        if (error instanceof Error && /duplicate/i.test(error.message)) {
          throw new BadValueError(
            `Password policy for tenant ${passwordPolicy.tenantId} already exists.`,
          );
        }
        throw error;
      }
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
