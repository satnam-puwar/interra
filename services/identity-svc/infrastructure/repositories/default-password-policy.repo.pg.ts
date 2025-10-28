import type { Kysely } from 'kysely';
import type { IDefaultPasswordRepository } from '@domain/interfaces/default-password-repo';
import { DefaultPasswordPolicy } from '@domain/entities/default-password-policy.entity';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';

export class PgDefaultPasswordRepo implements IDefaultPasswordRepository {
  private readonly _client: Kysely<IdentityDatabase>;

  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  // Centralized mapper to convert a raw row from identity.default_password_policy into a domain DefaultPasswordPolicy
  private static mapToDefaultPasswordPolicy(row: DefaultPasswordPolicyRow): DefaultPasswordPolicy {
    return new DefaultPasswordPolicy(
      {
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

  async get(): Promise<DefaultPasswordPolicy> {
    // Get the single default password policy record
    const policy = await this._client
      .selectFrom('identity.default_password_policy')
      .selectAll()
      .executeTakeFirst();

    if (!policy) {
      throw new NotFoundError('Default password policy not found');
    }

    return PgDefaultPasswordRepo.mapToDefaultPasswordPolicy(policy as DefaultPasswordPolicyRow);
  }

  async save(passwordPolicy: DefaultPasswordPolicy): Promise<DefaultPasswordPolicy> {
    // Use upsert (INSERT ... ON CONFLICT DO UPDATE) for unified save
    const upserted = await this._client
      .insertInto('identity.default_password_policy')
      .values({
        id: passwordPolicy.id.attributes.value,
        minLength: passwordPolicy.attributes.minLength,
        maxLength: passwordPolicy.attributes.maxLength,
        requireUppercase: passwordPolicy.attributes.requireUppercase,
        requireLowercase: passwordPolicy.attributes.requireLowercase,
        requireNumber: passwordPolicy.attributes.requireNumber,
        requireSpecialChar: passwordPolicy.attributes.requireSpecialChar,
        enforceHistory: passwordPolicy.attributes.enforceHistory,
        historyCount: passwordPolicy.attributes.historyCount,
        enableMaxAge: passwordPolicy.attributes.enableMaxAge,
        maxAgeDays: passwordPolicy.attributes.maxAgeDays,
        enableMinAge: passwordPolicy.attributes.enableMinAge,
        minAgeDays: passwordPolicy.attributes.minAgeDays,
        requireChangeOnFirstLogin: passwordPolicy.attributes.requireChangeOnFirstLogin,
        createdAt: passwordPolicy.createdAt,
        updatedAt: passwordPolicy.updatedAt,
        createdBy: passwordPolicy.createdBy.attributes.value,
        updatedBy: passwordPolicy.updatedBy.attributes.value,
      })
      .onConflict(oc =>
        oc.columns(['id']).doUpdateSet({
          minLength: passwordPolicy.attributes.minLength,
          maxLength: passwordPolicy.attributes.maxLength,
          requireUppercase: passwordPolicy.attributes.requireUppercase,
          requireLowercase: passwordPolicy.attributes.requireLowercase,
          requireNumber: passwordPolicy.attributes.requireNumber,
          requireSpecialChar: passwordPolicy.attributes.requireSpecialChar,
          enforceHistory: passwordPolicy.attributes.enforceHistory,
          historyCount: passwordPolicy.attributes.historyCount,
          enableMaxAge: passwordPolicy.attributes.enableMaxAge,
          maxAgeDays: passwordPolicy.attributes.maxAgeDays,
          enableMinAge: passwordPolicy.attributes.enableMinAge,
          minAgeDays: passwordPolicy.attributes.minAgeDays,
          requireChangeOnFirstLogin: passwordPolicy.attributes.requireChangeOnFirstLogin,
          // preserve original createdBy/createdAt, only update updatedBy/updatedAt on conflict
          updatedBy: passwordPolicy.updatedBy.attributes.value,
          updatedAt: passwordPolicy.updatedAt,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return PgDefaultPasswordRepo.mapToDefaultPasswordPolicy(upserted as DefaultPasswordPolicyRow);
  }
}

// Row shape returned by Kysely for identity.default_password_policy
type DefaultPasswordPolicyRow = {
  id: string;
  minLength: number;
  maxLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSpecialChar: boolean;
  enforceHistory: boolean;
  historyCount: number | null;
  enableMaxAge: boolean;
  maxAgeDays: number | null;
  enableMinAge: boolean;
  minAgeDays: number | null;
  requireChangeOnFirstLogin: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
  createdBy: string;
  updatedBy: string;
};
