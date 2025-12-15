import { describe, it, expect, afterAll, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import type { IdentityDatabase } from '../database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { PgUser2FaRepo } from './pg-user-2fa.repo';
import { CamelCasePlugin } from 'kysely';
import type {
  UserCodeRequest,
  User2FaActivateRequest,
  User2FaDeactivateRequest,
} from '@domain/interfaces/user-2fa-service';

// Set required env vars for tests
process.env.EXTERNALAUTH_BASE_URL = 'http://localhost:9000';
process.env.EXTERNALAUTH_CLIENT_ID = 'test-client-id';
process.env.EXTERNALAUTH_CLIENT_SECRET = 'test-client-secret';
process.env.EXTERNALAUTH_REDIRECT_URI = 'http://localhost:9000/callback';
process.env.EXTERNALAUTH_API_KEY = 'test-api-key';
process.env.EXTERNALAUTH_SUPER_KEY = 'test-super-key';
process.env.MAGIC_LOGIN_TEMPLATE_ID = 'test-magic-login-template-id';
process.env.ACCOUNT_LOCK_CANCEL_EMAIL_TEMPLATE_ID = 'test-account-lock-cancel-template-id';
process.env.ACCOUNT_LOCK_END_EMAIL_TEMPLATE_ID = 'test-account-lock-end-template-id';
process.env.ACCOUNT_LOCK_MODIFY_EMAIL_TEMPLATE_ID = 'test-account-lock-modify-template-id';
process.env.ACCOUNT_LOCK_START_EMAIL_TEMPLATE_ID = 'test-account-lock-start-template-id';

// Mock fetch globally
const fetchMock = vi.fn();
global.fetch = fetchMock as any;

let db: Kysely<IdentityDatabase>;
let repo: PgUser2FaRepo;
let userId: UUID;
let tenantId: UUID;
let pool: Pool;
let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];

beforeAll(async () => {
  const snapshot = await setupDatabaseSnapshot();
  ({ pgContainer } = snapshot);
  pool = new Pool({ ...snapshot.connectionConfig, max: 1 });
  db = new Kysely<IdentityDatabase>({
    dialect: new PostgresDialect({ pool }),
    plugins: [new CamelCasePlugin()],
  });
  repo = new PgUser2FaRepo(db);
}, 60000);

afterAll(async () => {
  await db.destroy();
  await pgContainer.stop();
});

afterEach(async () => {
  await pool.query('ROLLBACK');
});

beforeEach(async () => {
  fetchMock.mockClear();
  await pool.query('BEGIN');
  tenantId = new UUID();
  userId = new UUID();
  await db
    .insertInto('identity.tenants')
    .values({
      id: tenantId.attributes.value,
      name: 'Test Tenant',
      contactEmail: 'tenant@example.com',
      contactNumber: null,
      address: null,
      isActive: true,
      createdBy: userId.attributes.value,
      updatedBy: userId.attributes.value,
    })
    .execute();
  await db
    .insertInto('identity.users')
    .values({
      id: userId.attributes.value,
      authId: userId.attributes.value,
      firstName: 'Test',
      lastName: 'User',
      email: 'testuser@example.com',
      username: 'testuser',
      phoneNumber: '+1234567890',
      isActive: true,
      createdBy: userId.attributes.value,
      updatedBy: userId.attributes.value,
      tenantId: tenantId.attributes.value,
      twoFactorEnabled: false,
      twoFactorMethod: 'email',
    })
    .execute();
});

describe('PgUser2FaRepo', () => {
  it('activates 2FA and sets twoFactorEnabled to true', async () => {
    const jsonMock = vi.fn().mockResolvedValue({ recoveryCodes: ['code1', 'code2', 'code3'] });
    fetchMock.mockResolvedValueOnce({ status: 200, ok: true, json: jsonMock });
    const body: User2FaActivateRequest = {
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    };
    // Pre-activation: check user exists
    const preUser = await db
      .selectFrom('identity.users')
      .selectAll()
      .where('id', '=', userId.attributes.value)
      .executeTakeFirst();
    expect(preUser).toBeDefined();
    const result = await repo.activate2Fa(body);
    expect(jsonMock).toHaveBeenCalled();
    expect(result).toEqual({ recoveryCodes: ['code1', 'code2', 'code3'] });
    // Assert DB twoFactorEnabled is true
    const dbUser = await db
      .selectFrom('identity.users')
      .selectAll()
      .where('id', '=', userId.attributes.value)
      .executeTakeFirst();
    console.log('Post-activation user:', dbUser);
    expect(dbUser?.twoFactorEnabled).toBe(true);
  });

  it('throws when trying to activate authenticator method without secret', async () => {
    const body: User2FaActivateRequest = {
      tenantId: tenantId,
      authId: userId,
      method: 'authenticator',
      code: '123456',
      secret: '', // Empty secret - intentionally invalid for testing
    };
    await expect(repo.activate2Fa(body)).rejects.toThrow(
      'Secret is required for authenticator method. Call generateTotpSecret first to get the secret.',
    );
  });

  it('throws on non-200 response from activate2Fa', async () => {
    const textMock = vi.fn().mockResolvedValue('Bad Request');
    fetchMock.mockResolvedValueOnce({ status: 400, ok: false, text: textMock });
    const body: User2FaActivateRequest = {
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    };
    await expect(repo.activate2Fa(body)).rejects.toThrow('Failed to activate 2FA');
  });

  it('deactivates 2FA and sets twoFactorEnabled to false', async () => {
    fetchMock.mockResolvedValueOnce({
      status: 200,
      ok: true,
      json: vi.fn().mockResolvedValue({ recoveryCodes: ['code1', 'code2', 'code3'] }),
    });
    await repo.activate2Fa({
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    });
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValue({ user: { twoFactor: { methods: [{ id: 'mid', method: 'email' }] } } }),
    });
    fetchMock.mockResolvedValueOnce({ status: 200, ok: true });
    const body: User2FaDeactivateRequest = {
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      code: '123456',
    };
    const result = await repo.deactivate2Fa(body);
    expect(result).toBe('2Fa deactivated successfully');
    // Assert DB twoFactorEnabled is false
    const dbUser = await db
      .selectFrom('identity.users')
      .selectAll()
      .where('id', '=', userId.attributes.value)
      .executeTakeFirst();
    expect(dbUser?.twoFactorEnabled).toBe(false);
  });

  it('throws if user not found in FusionAuth', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false });
    const body: User2FaDeactivateRequest = {
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      code: '123456',
    };
    await expect(repo.deactivate2Fa(body)).rejects.toThrow('User not found in external auth provider');
  });

  it('throws if 2FA is not enabled for user', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValue({ user: { twoFactor: { methods: [] } } }),
    });
    const body: User2FaDeactivateRequest = {
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      code: '123456',
    };
    await expect(repo.deactivate2Fa(body)).rejects.toThrow('2FA is not enabled for this user');
  });

  it('throws if requested method is not enabled for user', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValue({ user: { twoFactor: { methods: [{ id: 'mid', method: 'sms' }] } } }),
    });
    const body: User2FaDeactivateRequest = {
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      code: '123456',
    };
    await expect(repo.deactivate2Fa(body)).rejects.toThrow('Requested 2FA method "email" is not enabled for this user');
  });

  it('throws if deactivate fetch fails', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValue({ user: { twoFactor: { methods: [{ id: 'mid', method: 'email' }] } } }),
    });
    fetchMock.mockResolvedValueOnce({ status: 400 });
    const body: User2FaDeactivateRequest = {
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      code: '123456',
    };
    await expect(repo.deactivate2Fa(body)).rejects.toThrow('Failed to deactivate 2FA');
  });

  it('sendEmailCode returns Success on 200 response', async () => {
    fetchMock.mockResolvedValueOnce({ status: 200, ok: true });
    const body: UserCodeRequest = {
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      email: 'testuser@example.com',
    };
    const result = await repo.sendEmailCode(body);
    expect(result).toEqual({
      message: '2FA code sent successfully. Please check your email.',
    });
  });

  it('sendEmailCode throws on non-200 response', async () => {
    const textMock = vi.fn().mockResolvedValue('Bad Request');
    fetchMock.mockResolvedValueOnce({ status: 400, ok: false, statusText: 'Bad Request', text: textMock });
    const body: UserCodeRequest = {
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      email: 'testuser@example.com',
    };
    await expect(repo.sendEmailCode(body)).rejects.toThrow('Failed to send 2FA code: 400 Bad Request');
  });

  it('does not activate 2FA if FusionAuth returns error', async () => {
    const textMock = vi.fn().mockResolvedValue('Internal Server Error');
    fetchMock.mockResolvedValueOnce({ status: 500, ok: false, text: textMock });
    const body: User2FaActivateRequest = {
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    };
    // Pre-activation: check user exists
    const preUser = await db
      .selectFrom('identity.users')
      .selectAll()
      .where('id', '=', userId.attributes.value)
      .executeTakeFirst();
    // Debug output
    console.log('Pre-activation user:', preUser);
    expect(preUser).toBeDefined();
    await expect(repo.activate2Fa(body)).rejects.toThrow('Failed to activate 2FA');
    // Assert DB twoFactorEnabled is still false
    const dbUser = await db
      .selectFrom('identity.users')
      .selectAll()
      .where('id', '=', userId.attributes.value)
      .executeTakeFirst();
    console.log('Post-activation user:', dbUser);
    expect(dbUser?.twoFactorEnabled).toBe(false);
  });

  it('does not deactivate 2FA if FusionAuth returns error', async () => {
    // First, activate 2FA
    fetchMock.mockResolvedValueOnce({
      status: 200,
      ok: true,
      json: vi.fn().mockResolvedValue({ recoveryCodes: ['code1', 'code2', 'code3'] }),
    });
    await repo.activate2Fa({
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    });
    // Now, mock FusionAuth user fetch and 2FA deactivation error
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValue({
        user: { twoFactor: { methods: [{ id: 'mid', method: 'email' }] } },
      }),
    });
    const textMock = vi.fn().mockResolvedValue('Internal Server Error');
    fetchMock.mockResolvedValueOnce({ status: 500, text: textMock });
    const body: User2FaDeactivateRequest = {
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      code: '123456',
    };
    await expect(repo.deactivate2Fa(body)).rejects.toThrow('Failed to deactivate 2FA');
    // Assert DB twoFactorEnabled is still true
    const dbUser = await db
      .selectFrom('identity.users')
      .selectAll()
      .where('id', '=', userId.attributes.value)
      .executeTakeFirst();
    expect(dbUser?.twoFactorEnabled).toBe(true);
  });

  it('does not change DB if activation is called twice', async () => {
    const jsonMock = vi.fn().mockResolvedValue({ recoveryCodes: ['code1', 'code2', 'code3'] });
    fetchMock.mockResolvedValueOnce({ status: 200, ok: true, json: jsonMock });
    await repo.activate2Fa({
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    });
    // Try to activate again
    fetchMock.mockResolvedValueOnce({ status: 200, ok: true, json: jsonMock });
    await repo.activate2Fa({
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    });
    // Assert DB twoFactorEnabled is still true
    const dbUser = await db
      .selectFrom('identity.users')
      .selectAll()
      .where('id', '=', userId.attributes.value)
      .executeTakeFirst();
    expect(dbUser?.twoFactorEnabled).toBe(true);
  });

  it('throws on invalid UUIDs for activation', async () => {
    const body: User2FaActivateRequest = {
      tenantId: 'invalid-uuid',
      authId: 'invalid-uuid',
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    } as any;
    await expect(repo.activate2Fa(body)).rejects.toThrow();
  });

  it('throws on invalid UUIDs for deactivation', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false });
    const body: User2FaDeactivateRequest = {
      tenantId: 'invalid-uuid',
      authId: 'invalid-uuid',
      method: 'email',
      code: '123456',
    } as any;
    await expect(repo.deactivate2Fa(body)).rejects.toThrow();
  });

  it('rolls back twoFactorEnabled and twoFactorMethod on activate2Fa error', async () => {
    // Test rollback: FusionAuth succeeds but then response.json() fails
    // This simulates a scenario where FusionAuth activation succeeds but parsing the response fails
    // Set initial state: twoFactorEnabled is false
    let dbUser = await db
      .selectFrom('identity.users')
      .selectAll()
      .where('id', '=', userId.attributes.value)
      .executeTakeFirst();
    expect(dbUser?.twoFactorEnabled).toBe(false);

    // Mock FusionAuth to succeed (status 200), but make json() throw an error
    // This will set fusionAuthActivated = true, then fail on response.json()
    // triggering the rollback mechanism
    const jsonMock = vi.fn().mockRejectedValue(new Error('Failed to parse response'));
    fetchMock.mockResolvedValueOnce({ status: 200, ok: true, json: jsonMock });

    const body: User2FaActivateRequest = {
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    };

    await expect(repo.activate2Fa(body)).rejects.toThrow('Failed to activate 2FA');

    // Assert DB twoFactorEnabled is rolled back to false (rollback happened)
    dbUser = await db
      .selectFrom('identity.users')
      .selectAll()
      .where('id', '=', userId.attributes.value)
      .executeTakeFirst();
    expect(dbUser?.twoFactorEnabled).toBe(false);
    expect(dbUser?.twoFactorMethod).toBe('email');
  });

  it('rolls back twoFactorEnabled and twoFactorMethod on deactivate2Fa error', async () => {
    // First, activate 2FA manually in DB to simulate already active state
    await db
      .updateTable('identity.users')
      .set({ twoFactorEnabled: true })
      .set({ twoFactorMethod: 'email' })
      .where('id', '=', userId.attributes.value)
      .execute();

    // Now try to deactivate, but mock the external calls to fail at the right point
    // First mock: GET user from FusionAuth (should succeed)
    const userDataJson = vi
      .fn()
      .mockResolvedValue({ user: { twoFactor: { methods: [{ id: 'mid', method: 'email' }] } } });
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: userDataJson,
    });
    // Second mock: DELETE deactivate call (should fail)
    const textMock = vi.fn().mockResolvedValue('Internal Server Error');
    fetchMock.mockResolvedValueOnce({ status: 500, ok: false, text: textMock });
    const body: User2FaDeactivateRequest = {
      tenantId: tenantId,
      authId: userId,
      method: 'email',
      code: '123456',
    };
    await expect(repo.deactivate2Fa(body)).rejects.toThrow('Failed to deactivate 2FA');
    // Assert DB twoFactorEnabled is rolled back to true
    const dbUser = await db
      .selectFrom('identity.users')
      .selectAll()
      .where('id', '=', userId.attributes.value)
      .executeTakeFirst();
    expect(dbUser?.twoFactorEnabled).toBe(true);
    expect(dbUser?.twoFactorMethod).toBe('email');
  });
});
