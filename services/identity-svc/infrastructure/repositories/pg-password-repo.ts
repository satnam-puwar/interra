import { PasswordPolicy, type PasswordAttributes } from '@domain/entities/password-policy';
import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { sql, type Kysely, type Selectable } from 'kysely';

export class PgPasswordRepo implements IPasswordRepository {
  private readonly _client: Kysely<IdentityDatabase>;
  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  // Centralized mapper to convert a raw row from identity.password_policies into a domain PasswordPolicy
  // Keeps construction logic (including metadata conversions) in one place to avoid duplication.
  // Row shape returned by Kysely for identity.password_policies
  // (Using a minimal structural type instead of any for lint compliance.)
  private static reconstructPasswordPolicy(
    data: Selectable<IdentityDatabase['identity.password_policies']>,
  ): PasswordPolicy {
    return new PasswordPolicy(
      {
        tenantId: data.tenantId,
        minLength: data.minLength,
        maxLength: data.maxLength,
        requireUppercase: data.requireUppercase,
        requireLowercase: data.requireLowercase,
        requireNumber: data.requireNumber,
        requireSpecialChar: data.requireSpecialChar,
        enforceHistory: data.enforceHistory,
        historyCount: data.historyCount,
        enableMaxAge: data.enableMaxAge,
        maxAgeDays: data.maxAgeDays,
        enableMinAge: data.enableMinAge,
        minAgeDays: data.minAgeDays,
        requireChangeOnFirstLogin: data.requireChangeOnFirstLogin,
      },
      {
        id: new UUID(data.id),
        createdAt: new Date(data.createdAt),
        updatedAt: new Date(data.updatedAt),
        createdBy: new UUID(data.createdBy),
        updatedBy: new UUID(data.updatedBy),
      },
    );
  }

  async save(passwordPolicy: PasswordAttributes, userId: UUID, id: UUID): Promise<PasswordPolicy> {
    // First, check if a policy with this ID exists
    const existingPolicy = await this._client
      .selectFrom('identity.password_policies')
      .select('id')
      .where('id', '=', id.attributes.value)
      .executeTakeFirst();

    if (existingPolicy) {
      // Policy exists - perform UPDATE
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
        .where('tenantId', '=', passwordPolicy.tenantId)
        .returningAll()
        .executeTakeFirst();

      // If no rows were updated, it means tenant/ID don't match
      if (!updatedPolicy) {
        throw new BadValueError(`Tenant ID and Policy ID do not match.`);
      }
      return PgPasswordRepo.reconstructPasswordPolicy(updatedPolicy);
    } else {
      // Policy doesn't exist - perform INSERT
      const insertedPolicy = await this._client
        .insertInto('identity.password_policies')
        .values({
          id: id.attributes.value,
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
        .executeTakeFirstOrThrow();

      return PgPasswordRepo.reconstructPasswordPolicy(insertedPolicy);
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
    return PgPasswordRepo.reconstructPasswordPolicy(policy);
  }
}
