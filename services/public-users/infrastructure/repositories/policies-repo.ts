import type { Kysely } from 'kysely';
import type { PublicUsersDB } from '../database/database';
import type { PoliciesTable } from '../database/schemas/policies-table';

export class PoliciesRepository {
  constructor(private readonly db: Kysely<PublicUsersDB>) {}

  async getLatestPolicy(type: string, language: string = 'en'): Promise<PoliciesTable | undefined> {
    return this.db
      .selectFrom('public_users.policies')
      .selectAll()
      .where('type', '=', type)
      .where('language', '=', language)
      .orderBy('version', 'desc')
      .limit(1)
      .executeTakeFirst();
  }

  async getAllPolicies(): Promise<PoliciesTable[]> {
    return this.db
      .selectFrom('public_users.policies')
      .selectAll()
      .execute();
  }
}