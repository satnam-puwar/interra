import { sql, type Kysely } from 'kysely';
import type { IDefaultPasswordRepository } from '@domain/interfaces/default-password-repo';
import {
  DefaultPasswordPolicy,
  type DefaultPasswordAttributes,
} from '@domain/entities/default-password-policy';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, BadValueError } from '@intterra/errors';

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

  async update(
    defaultPasswordPolicy: DefaultPasswordAttributes,
    userId: UUID,
  ): Promise<DefaultPasswordPolicy> {
    // Get the current record first to ensure it exists
    const existingPolicy = await this.get();

    const updatedPolicy = await this._client
      .updateTable('identity.default_password_policy')
      .set({
        minLength: defaultPasswordPolicy.minLength,
        maxLength: defaultPasswordPolicy.maxLength,
        requireUppercase: defaultPasswordPolicy.requireUppercase,
        requireLowercase: defaultPasswordPolicy.requireLowercase,
        requireNumber: defaultPasswordPolicy.requireNumber,
        requireSpecialChar: defaultPasswordPolicy.requireSpecialChar,
        enforceHistory: defaultPasswordPolicy.enforceHistory,
        historyCount: defaultPasswordPolicy.historyCount ?? null,
        enableMaxAge: defaultPasswordPolicy.enableMaxAge,
        maxAgeDays: defaultPasswordPolicy.maxAgeDays ?? null,
        enableMinAge: defaultPasswordPolicy.enableMinAge,
        minAgeDays: defaultPasswordPolicy.minAgeDays ?? null,
        requireChangeOnFirstLogin: defaultPasswordPolicy.requireChangeOnFirstLogin,
        updatedBy: userId.attributes.value,
        updatedAt: sql`NOW()`,
      })
      .where('id', '=', existingPolicy.id.attributes.value)
      .returningAll()
      .executeTakeFirst();

    // If no rows were updated, throw an error
    if (updatedPolicy == null) {
      throw new BadValueError('Default password policy could not be updated');
    }

    return PgDefaultPasswordRepo.mapToDefaultPasswordPolicy(
      updatedPolicy as DefaultPasswordPolicyRow,
    );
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
