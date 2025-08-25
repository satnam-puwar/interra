import type { Kysely } from 'kysely';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UserMfa } from '@domain/entities/';
import { UUID } from '@intterra/shared-domain/value-objects';

function reconstructUserMfa(mfaData: {
  id: string;
  userId: string;
  mfaType: string;
  mfaValue: string | null;
  isEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
}): UserMfa {
  return new UserMfa(
    {
      userId: new UUID(mfaData.userId),
      mfaType: mfaData.mfaType,
      mfaValue: mfaData.mfaValue,
      isEnabled: mfaData.isEnabled,
    },
    {
      id: new UUID(mfaData.id),
      createdAt: mfaData.createdAt,
      updatedAt: mfaData.updatedAt,
      createdBy: new UUID(mfaData.createdBy),
      updatedBy: new UUID(mfaData.updatedBy),
    },
  );
}

export class PgUserMfaRepo {
  private readonly _client: Kysely<IdentityDatabase>;

  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async save(mfa: UserMfa): Promise<UserMfa> {
    const existingMfa = await this._client
      .selectFrom('identity.user_mfa')
      .where('userId', '=', mfa.attributes.userId.attributes.value)
      .where('mfaType', '=', mfa.attributes.mfaType)
      .selectAll()
      .executeTakeFirst();

    let savedMfa: any;

    if (existingMfa) {
      // ✅ UPDATE existing MFA (by userId + mfaType)
      savedMfa = await this._client
        .updateTable('identity.user_mfa')
        .set({
          mfaValue: mfa.attributes.mfaValue,
          isEnabled: mfa.attributes.isEnabled,
          updatedBy: mfa.updatedBy.attributes.value,
          updatedAt: new Date(),
        })
        .where('userId', '=', mfa.attributes.userId.attributes.value)
        .where('mfaType', '=', mfa.attributes.mfaType)
        .returningAll()
        .executeTakeFirstOrThrow();
    } else {
      // ✅ INSERT new MFA
      savedMfa = await this._client
        .insertInto('identity.user_mfa')
        .values({
          id: mfa.id.attributes.value, // still using UUID VO
          userId: mfa.attributes.userId.attributes.value,
          mfaType: mfa.attributes.mfaType,
          mfaValue: mfa.attributes.mfaValue,
          isEnabled: mfa.attributes.isEnabled,
          createdBy: mfa.createdBy.attributes.value,
          createdAt: new Date(),
          updatedBy: mfa.updatedBy.attributes.value,
          updatedAt: new Date(),
        })
        .returningAll()
        .executeTakeFirstOrThrow();
    }

    return reconstructUserMfa(savedMfa);
  }

  async getByUserId(userId: UUID): Promise<UserMfa[]> {
    const rows = await this._client
      .selectFrom('identity.user_mfa')
      .where('userId', '=', userId.attributes.value)
      .selectAll()
      .execute();

    return rows.map(reconstructUserMfa);
  }
}
