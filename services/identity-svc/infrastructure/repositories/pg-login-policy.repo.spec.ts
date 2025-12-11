import { describe, it, expect, beforeEach, afterEach, afterAll, vi, beforeAll } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { CamelCasePlugin } from 'kysely';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgLoginPolicyRepo } from './pg-login-policy.repo';
import { TenantLoginPolicy } from '@domain/entities/tenant-login-policy';

// Integration-ish tests: DB snapshot + mocked external HTTP via global.fetch

describe('PgLoginPolicyRepo', () => {
  let db: Kysely<IdentityDatabase> | null;
  let repo: PgLoginPolicyRepo;
  let pgContainer: any;
  let connectionConfig: any;
  let systemUserId: UUID;
  let tenantId: UUID;

  beforeAll(async () => {
    const snapshot = await setupDatabaseSnapshot();
    ({ pgContainer, connectionConfig } = snapshot);
    systemUserId = new UUID();
    tenantId = new UUID();
  }, 60000);

  beforeEach(async () => {
    // minimal env required by repo
    process.env.ACCOUNT_LOCK_START_EMAIL_TEMPLATE_ID = 'start';
    process.env.ACCOUNT_LOCK_END_EMAIL_TEMPLATE_ID = 'end';
    process.env.ACCOUNT_LOCK_MODIFY_EMAIL_TEMPLATE_ID = 'modify';
    process.env.ACCOUNT_LOCK_CANCEL_EMAIL_TEMPLATE_ID = 'cancel';
    process.env.MAGIC_LOGIN_TEMPLATE_ID = 'magic';
    process.env.EXTERNALAUTH_BASE_URL = 'http://localhost:4000';
    process.env.EXTERNALAUTH_API_KEY = 'api-key';
    process.env.EXTERNALAUTH_CLIENT_ID = 'client-id';
    process.env.EXTERNALAUTH_CLIENT_SECRET = 'client-secret';
    process.env.EXTERNALAUTH_REDIRECT_URI = 'http://localhost:3000/callback';
    process.env.EXTERNALAUTH_SUPER_KEY = 'super-key';

    await pgContainer.restoreSnapshot();
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({ pool: new Pool(connectionConfig) }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new PgLoginPolicyRepo(db);

    // seed a tenant used by tests
    await db
      .insertInto('identity.tenants')
      .values({
        id: tenantId.attributes.value,
        name: 'T',
        contactEmail: 't@example.com',
        contactNumber: null,
        address: null,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
        externalAuthId: tenantId.attributes.value,
      })
      .execute();
  });

  afterEach(async () => {
    if (db !== null) {
      await db.destroy();
      db = null;
    }
    const g: any = global as any;
    if (typeof g.fetch === 'function' && typeof g.fetch.mockClear === 'function') {
      g.fetch.mockClear();
    }
    try {
      delete (global as any).fetch;
    } catch {}
  });

  afterAll(async () => {
    if (pgContainer !== undefined && pgContainer !== null) {
      if (typeof pgContainer.stop === 'function') {
        await pgContainer.stop();
      }
    }
  });

  function mockFetchSequence(responses: Array<{ status: number; body?: unknown; text?: string }>): void {
    let idx = 0;
    (global as any).fetch = vi.fn(() => {
      if (idx >= responses.length) return null as unknown as Response;
      const r = responses[idx++];
      return {
        status: r.status,
        json: async (): Promise<unknown> => {
          if (r.body === undefined) return Promise.reject(new Error('No body'));
          return Promise.resolve(r.body);
        },
        text: async (): Promise<string> => Promise.resolve(r.text ?? JSON.stringify(r.body)),
      } as unknown as Response;
    });
  }

  describe('save', () => {
    it('creates new login policy with user action', async () => {
      const policy = TenantLoginPolicy.create(
        {
          tenantId,
          maxFailedAttempts: 3,
          lockConfiguration: {
            duration: 10,
            durationUnit: 'MINUTES',
          },
          loginPolicyName: 'policy',
          loginPolicyDescription: 'desc',
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: systemUserId,
          updatedBy: systemUserId,
        },
      );

      const res = await repo.save(policy);

      expect(res.maxFailedAttempts).toBe(3);
      expect(res.lockConfiguration.duration).toBe(10);
      expect(res.lockConfiguration.durationUnit).toBe('MINUTES');
    });

    it('updates existing policy when userActionId already exists', async () => {
      // Create existing policy
      await db!
        .insertInto('identity.tenant_login_policy')
        .values({
          id: new UUID().attributes.value,
          tenantId: tenantId.attributes.value,
          maxFailedAttempts: 3,
          lockDuration: 5,
          lockDurationUnit: 'MINUTES',
          loginPolicyName: 'old-policy',
          loginPolicyDescription: undefined,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      mockFetchSequence([
        // Only one PATCH call since userActionId exists
        { status: 200, body: { success: true } },
      ]);

      const existingPolicy = await repo.getLoginPolicy(tenantId);
      if (!existingPolicy) {
        throw new Error('Expected existing policy to exist');
      }
      existingPolicy.updatePolicy(7, { duration: 60, durationUnit: 'MINUTES' }, systemUserId);
      existingPolicy.attributes.loginPolicyName = 'policy2';
      existingPolicy.attributes.loginPolicyDescription = undefined;
      existingPolicy.updatedBy = systemUserId;

      const res = await repo.save(existingPolicy);

      expect(res.maxFailedAttempts).toBe(7);
      expect(res.lockConfiguration.duration).toBe(60);
      expect(res.lockConfiguration.durationUnit).toBe('MINUTES');
    });
  });

  describe('getLoginPolicy', () => {
    it('returns null when no login policy exists', async () => {
      const result = await repo.getLoginPolicy(new UUID());
      expect(result).toBeNull();
    });

    it('returns policy when present', async () => {
      await db!
        .insertInto('identity.tenant_login_policy')
        .values({
          id: new UUID().attributes.value,
          tenantId: tenantId.attributes.value,
          maxFailedAttempts: 4,
          lockDuration: 12,
          lockDurationUnit: 'HOURS',
          loginPolicyName: 'test-policy',
          loginPolicyDescription: undefined,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const res = await repo.getLoginPolicy(tenantId);
      if (!res) {
        throw new Error('Expected policy to exist');
      }
      expect(res.maxFailedAttempts).toBe(4);
      expect(res.lockConfiguration.duration).toBe(12);
      expect(res.lockConfiguration.durationUnit).toBe('HOURS');
    });
  });
});
