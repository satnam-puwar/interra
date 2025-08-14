/* eslint-disable */
import type { Kysely } from 'kysely';
import type { PublicUsersDB } from '@infrastructure/database/database';
import type { PoliciesTable } from '@infrastructure/database/schemas/policies-table';
import { Policy } from '@domain/entities/policy';
import { UUID } from '@intterra/shared-domain/value-objects';

// Helper function to reconstruct a domain entity from a database row
function reconstructPolicy(policiesTable: PoliciesTable): Policy {
  const { createdAt } = policiesTable;
  const { updatedAt } = policiesTable;

  return new Policy(
    {
      type: policiesTable.type,
      version: policiesTable.version,
      language: policiesTable.language,
      title: policiesTable.title,
      content: policiesTable.content,
      lastUpdatedAt: new Date(policiesTable.last_updated_at), // Use snake_case
    },
    {
      id: new UUID(String(policiesTable.id)),
      createdAt: new Date(createdAt),
      updatedAt: new Date(updatedAt),
      createdBy: new UUID('00000000-0000-0000-0000-000000000000'),
      updatedBy: new UUID('00000000-0000-0000-0000-000000000000'),
    }
  );
}

export class PoliciesRepository {
  constructor(private readonly _dbClient: Kysely<PublicUsersDB>) { }

  async getLatestPolicy(type: string, language: string = 'en'): Promise<Policy | undefined> {
    const policy = await this._dbClient
      .selectFrom('public_users.policies')
      .where('type', '=', type)
      .where('language', '=', language)
      .orderBy('version', 'desc')
      .selectAll()
      .executeTakeFirst();
    return policy ? reconstructPolicy(policy) : undefined;
  }

  async getAllPolicies(): Promise<Policy[]> {
    const policies = await this._dbClient
      .selectFrom('public_users.policies')
      .selectAll()
      .execute();
    return policies.map(reconstructPolicy);
  }
}