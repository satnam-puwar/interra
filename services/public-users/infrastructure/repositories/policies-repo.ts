import type { Kysely, Selectable } from 'kysely';
import type { PublicUsersDB } from '@infrastructure/database/database';
import { Policy } from '@domain/entities/policy';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IPoliciesRepository } from '@domain/interfaces/policies-repository';

// Helper function to reconstruct a domain entity from a database row
function reconstructPolicy(policyData: Selectable<PublicUsersDB['public_users.policies']>): Policy {
  return new Policy(
    {
      type: policyData.type,
      version: policyData.version,
      language: policyData.language,
      title: policyData.title,
      content: policyData.content,
      lastUpdatedAt: new Date(policyData.lastUpdatedAt),
    },
    {
      id: new UUID(String(policyData.id)),
      createdAt: new Date(policyData.createdAt),
      updatedAt: new Date(policyData.updatedAt),
    },
  );
}

export class PoliciesRepository implements IPoliciesRepository {
  constructor(private readonly _dbClient: Kysely<PublicUsersDB>) {}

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
    const policies = await this._dbClient.selectFrom('public_users.policies').selectAll().execute();
    return policies.map(reconstructPolicy);
  }
}
