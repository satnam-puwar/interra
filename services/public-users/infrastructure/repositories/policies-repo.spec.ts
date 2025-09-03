import { describe, it, beforeEach, afterAll, afterEach, expect } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import type { PublicUsersDB } from '../database/database';
import { PoliciesRepository } from './policies-repo';
import { Policy } from '@domain/entities/policy';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('PoliciesRepository', async () => {
  let db: Kysely<PublicUsersDB>;
  let repo: PoliciesRepository;
  const snapshot = await setupDatabaseSnapshot();
  const { pgContainer } = snapshot;

  afterAll(async () => {
    await pgContainer.stop();
  });

  afterEach(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await pgContainer.restoreSnapshot();
    db = new Kysely<PublicUsersDB>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new PoliciesRepository(db);
  });

  async function insertPolicy(p: {
    id?: string;
    type: string;
    version: number;
    language: string;
    title: string;
    content: string;
    lastUpdatedAt?: Date;
    createdAt?: Date;
    updatedAt?: Date;
  }): Promise<void> {
    const now = new Date();
    await db
      .insertInto('public_users.policies')
      .values({
        id: p.id ?? new UUID().attributes.value,
        type: p.type,
        version: p.version,
        language: p.language,
        title: p.title,
        content: p.content,
        lastUpdatedAt: (p.lastUpdatedAt ?? now).toISOString(),
        createdAt: p.createdAt ?? now,
        updatedAt: p.updatedAt ?? now,
      })
      .execute();
  }

  describe('getLatestPolicy', () => {
    it('returns undefined when no policy exists for type/language', async () => {
      const uniqueType = `no-such-type-${new UUID().attributes.value}`;
      const latest = await repo.getLatestPolicy(uniqueType, 'en');
      expect(latest).toBeUndefined();
    });

    it('returns the highest version for given type and language', async () => {
      const type = `privacy-${new UUID().attributes.value}`;
      await insertPolicy({ type, version: 1, language: 'en', title: 'v1', content: 'c1' });
      await insertPolicy({ type, version: 3, language: 'en', title: 'v3', content: 'c3' });
      await insertPolicy({ type, version: 2, language: 'en', title: 'v2', content: 'c2' });

      const latest = await repo.getLatestPolicy(type, 'en');
      expect(latest).toBeInstanceOf(Policy);
      expect(latest?.version).toBe(3);
      expect(latest?.title).toBe('v3');
    });

    it('considers language when selecting latest', async () => {
      const type = `terms-${new UUID().attributes.value}`;
      await insertPolicy({ type, version: 1, language: 'en', title: 'en1', content: 'en' });
      await insertPolicy({ type, version: 2, language: 'fr', title: 'fr2', content: 'fr' });

      const enLatest = await repo.getLatestPolicy(type, 'en');
      const frLatest = await repo.getLatestPolicy(type, 'fr');

      expect(enLatest?.language).toBe('en');
      expect(frLatest?.language).toBe('fr');
      expect(frLatest?.version).toBe(2);
    });
  });

  describe('getAllPolicies', () => {
    it('returns an array of policies (may include seeded policies)', async () => {
      const all = await repo.getAllPolicies();
      expect(Array.isArray(all)).toBe(true);
      expect(all.length).toBeGreaterThanOrEqual(0);
    });

    it('includes newly inserted policies in the list', async () => {
      const typeA = `type-a-${new UUID().attributes.value}`;
      const typeB = `type-b-${new UUID().attributes.value}`;
      await insertPolicy({ type: typeA, version: 1, language: 'en', title: 'A1', content: 'A' });
      await insertPolicy({ type: typeB, version: 1, language: 'en', title: 'B1', content: 'B' });

      const all = await repo.getAllPolicies();
      const types = all.map(p => p.type);
      expect(types).toContain(typeA);
      expect(types).toContain(typeB);
    });
  });
});
