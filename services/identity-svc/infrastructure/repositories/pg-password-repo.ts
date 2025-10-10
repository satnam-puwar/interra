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

  // Centralized mapper to convert a raw row from identity.password_policies into a domain PasswordPolicy
  // Keeps construction logic (including metadata conversions) in one place to avoid duplication.
  // Row shape returned by Kysely for identity.password_policies
  // (Using a minimal structural type instead of any for lint compliance.)
  private static mapToPasswordPolicy(row: PasswordPolicyRow): PasswordPolicy {
    return new PasswordPolicy(
      {
        tenantId: row.tenantId,
        minLength: row.minLength,
        maxLength: row.maxLength,
        requireUppercase: row.requireUppercase,
        requireLowercase: row.requireLowercase,
        requireNumber: row.requireNumber,
        requireSpecialChar: row.requireSpecialChar,
        enforceHistory: row.enforceHistory,
        historyCount: row.historyCount,
        enableMaxAge: row.enableMaxAge,
        maxAgeDays: row.maxAgeDays,
        enableMinAge: row.enableMinAge,
        minAgeDays: row.minAgeDays,
        requireChangeOnFirstLogin: row.requireChangeOnFirstLogin,
      },
      {
        id: new UUID(row.id),
        createdAt: new Date(row.createdAt),
        updatedAt: new Date(row.updatedAt),
        createdBy: new UUID(row.createdBy),
        updatedBy: new UUID(row.updatedBy),
      },
    );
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
          historyCount: passwordPolicy.historyCount ?? null,
          enableMaxAge: passwordPolicy.enableMaxAge,
          maxAgeDays: passwordPolicy.maxAgeDays ?? null,
          enableMinAge: passwordPolicy.enableMinAge,
          minAgeDays: passwordPolicy.minAgeDays ?? null,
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
      return PgPasswordRepo.mapToPasswordPolicy(updatedPolicy as PasswordPolicyRow);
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
            historyCount: passwordPolicy.historyCount ?? null,
            enableMaxAge: passwordPolicy.enableMaxAge,
            maxAgeDays: passwordPolicy.maxAgeDays ?? null,
            enableMinAge: passwordPolicy.enableMinAge,
            minAgeDays: passwordPolicy.minAgeDays ?? null,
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
        return PgPasswordRepo.mapToPasswordPolicy(policy as PasswordPolicyRow);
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

    return PgPasswordRepo.mapToPasswordPolicy(policy as PasswordPolicyRow);
  }
}

// Extracted structural type describing a row from identity.password_policies
// (Helps avoid using 'any' and keeps mapping strongly typed.)
type PasswordPolicyRow = {
  id: string;
  tenantId: string;
  minLength: number;
  maxLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSpecialChar: boolean;
  enforceHistory: boolean;
  historyCount: number;
  enableMaxAge: boolean;
  maxAgeDays: number;
  enableMinAge: boolean;
  minAgeDays: number;
  requireChangeOnFirstLogin: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
  createdBy: string;
  updatedBy: string;
};
