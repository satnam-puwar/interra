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
        maxLength: data.maxLength ?? null,
        requireUppercase: data.requireUppercase,
        requireLowercase: data.requireLowercase,
        requireNumber: data.requireNumber,
        requireSpecialChar: data.requireSpecialChar,
        enforceHistory: data.enforceHistory,
        historyCount: data.historyCount ?? null,
        enableMaxAge: data.enableMaxAge,
        maxAgeDays: data.maxAgeDays ?? null,
        enableMinAge: data.enableMinAge,
        minAgeDays: data.minAgeDays ?? null,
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
    // Check if a policy with this ID exists and validate tenantId match
    const existingPolicy = await this._client
      .selectFrom('identity.password_policies')
      .select(['id', 'tenantId'])
      .where('id', '=', id.attributes.value)
      .executeTakeFirst();

    if (existingPolicy && existingPolicy.tenantId !== passwordPolicy.tenantId) {
      throw new BadValueError('Tenant ID and Policy ID do not match.');
    }

    // Use a single upsert (INSERT ... ON CONFLICT DO UPDATE) to merge insert/update logic
    const upserted = await this._client
      .insertInto('identity.password_policies')
      .values({
        id: id.attributes.value,
        tenantId: passwordPolicy.tenantId,
        minLength: passwordPolicy.minLength,
        maxLength: passwordPolicy.maxLength ?? undefined,
        requireUppercase: passwordPolicy.requireUppercase,
        requireLowercase: passwordPolicy.requireLowercase,
        requireNumber: passwordPolicy.requireNumber,
        requireSpecialChar: passwordPolicy.requireSpecialChar,
        enforceHistory: passwordPolicy.enforceHistory,
        historyCount: passwordPolicy.historyCount ?? undefined,
        enableMaxAge: passwordPolicy.enableMaxAge,
        maxAgeDays: passwordPolicy.maxAgeDays ?? undefined,
        enableMinAge: passwordPolicy.enableMinAge,
        minAgeDays: passwordPolicy.minAgeDays ?? undefined,
        requireChangeOnFirstLogin: passwordPolicy.requireChangeOnFirstLogin,
        createdBy: userId.attributes.value,
        updatedBy: userId.attributes.value,
        createdAt: sql`NOW()`,
        updatedAt: sql`NOW()`,
      })
      .onConflict(oc =>
        oc.columns(['id']).doUpdateSet({
          minLength: passwordPolicy.minLength,
          maxLength: passwordPolicy.maxLength ?? undefined,
          requireUppercase: passwordPolicy.requireUppercase,
          requireLowercase: passwordPolicy.requireLowercase,
          requireNumber: passwordPolicy.requireNumber,
          requireSpecialChar: passwordPolicy.requireSpecialChar,
          enforceHistory: passwordPolicy.enforceHistory,
          historyCount: passwordPolicy.historyCount ?? undefined,
          enableMaxAge: passwordPolicy.enableMaxAge,
          maxAgeDays: passwordPolicy.maxAgeDays ?? undefined,
          enableMinAge: passwordPolicy.enableMinAge,
          minAgeDays: passwordPolicy.minAgeDays ?? undefined,
          requireChangeOnFirstLogin: passwordPolicy.requireChangeOnFirstLogin,
          // preserve original createdBy, only update updatedBy/updatedAt on conflict
          updatedBy: userId.attributes.value,
          updatedAt: sql`NOW()`,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return PgPasswordRepo.reconstructPasswordPolicy(upserted);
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

  async delete(id: UUID): Promise<void> {
    await this._client.deleteFrom('identity.password_policies').where('id', '=', id.attributes.value).execute();
  }
}
