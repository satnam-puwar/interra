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
        // Map flat DB structure to nested domain structure
        history: row.enforceHistory
          ? { enabled: true, count: row.historyCount as number }
          : { enabled: false },
        maxAge: row.enableMaxAge
          ? { enabled: true, days: row.maxAgeDays as number }
          : { enabled: false },
        minAge: row.enableMinAge
          ? { enabled: true, days: row.minAgeDays as number }
          : { enabled: false },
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
    // Transform nested domain structure to flat database structure
    const dbValues = {
      id: passwordPolicy.id.attributes.value,
      minLength: passwordPolicy.attributes.minLength,
      maxLength: passwordPolicy.attributes.maxLength,
      requireUppercase: passwordPolicy.attributes.requireUppercase,
      requireLowercase: passwordPolicy.attributes.requireLowercase,
      requireNumber: passwordPolicy.attributes.requireNumber,
      requireSpecialChar: passwordPolicy.attributes.requireSpecialChar,
      enforceHistory: passwordPolicy.attributes.history.enabled,
      historyCount: passwordPolicy.attributes.history.enabled
        ? passwordPolicy.attributes.history.count
        : null,
      enableMaxAge: passwordPolicy.attributes.maxAge.enabled,
      maxAgeDays: passwordPolicy.attributes.maxAge.enabled
        ? passwordPolicy.attributes.maxAge.days
        : null,
      enableMinAge: passwordPolicy.attributes.minAge.enabled,
      minAgeDays: passwordPolicy.attributes.minAge.enabled
        ? passwordPolicy.attributes.minAge.days
        : null,
      requireChangeOnFirstLogin: passwordPolicy.attributes.requireChangeOnFirstLogin,
      createdAt: passwordPolicy.createdAt,
      updatedAt: passwordPolicy.updatedAt,
      createdBy: passwordPolicy.createdBy.attributes.value,
      updatedBy: passwordPolicy.updatedBy.attributes.value,
    };

    // Use upsert (INSERT ... ON CONFLICT DO UPDATE) for unified save
    const upserted = await this._client
      .insertInto('identity.default_password_policy')
      .values(dbValues)
      .onConflict(oc =>
        oc.columns(['id']).doUpdateSet({
          minLength: dbValues.minLength,
          maxLength: dbValues.maxLength,
          requireUppercase: dbValues.requireUppercase,
          requireLowercase: dbValues.requireLowercase,
          requireNumber: dbValues.requireNumber,
          requireSpecialChar: dbValues.requireSpecialChar,
          enforceHistory: dbValues.enforceHistory,
          historyCount: dbValues.historyCount,
          enableMaxAge: dbValues.enableMaxAge,
          maxAgeDays: dbValues.maxAgeDays,
          enableMinAge: dbValues.enableMinAge,
          minAgeDays: dbValues.minAgeDays,
          requireChangeOnFirstLogin: dbValues.requireChangeOnFirstLogin,
          // preserve original createdBy/createdAt, only update updatedBy/updatedAt on conflict
          updatedBy: dbValues.updatedBy,
          updatedAt: dbValues.updatedAt,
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
