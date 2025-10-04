import { describe, it, expect, afterAll, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import type { IdentityDatabase } from '../database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { PgUser2FaRepo } from './pg-user-2fa.repo';
import { CamelCasePlugin } from 'kysely';
import type {
  UserActivate2FaRequest,
  UserDeactivate2FaRequest,
  User2FaRequest,
} from '@domain/interfaces/user-2fa-service';

// Set required env vars for tests
process.env.EXTERNALAUTH_BASE_URL = 'http://localhost:9000';
process.env.EXTERNALAUTH_CLIENT_ID = 'test-client-id';
process.env.EXTERNALAUTH_CLIENT_SECRET = 'test-client-secret';
process.env.EXTERNALAUTH_REDIRECT_URI = 'http://localhost:9000/callback';
process.env.EXTERNALAUTH_API_KEY = 'test-api-key';

// Mock fetch globally
const fetchMock = vi.fn();
global.fetch = fetchMock as any;

let db: Kysely<IdentityDatabase>;
let repo: PgUser2FaRepo;
let userId: UUID;
let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
let pgContainer: any;

beforeAll(async () => {
  snapshot = await setupDatabaseSnapshot();
  ({ pgContainer } = snapshot);
}, 60000);

afterAll(async () => {
  if (pgContainer !== undefined && pgContainer !== null) await pgContainer.stop();
});

afterEach(async () => {
  await db.destroy();
});

beforeEach(async () => {
  await pgContainer.restoreSnapshot();
  db = new Kysely<IdentityDatabase>({
    dialect: new PostgresDialect({ pool: new Pool(snapshot.connectionConfig) }),
    plugins: [new CamelCasePlugin()],
  });
  repo = new PgUser2FaRepo(db);
  userId = new UUID();
  await db
    .insertInto('identity.tenants')
    .values({
      id: userId.attributes.value,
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
      tenantId: userId.attributes.value,
      twoFactorEnabled: false,
      twoFactorMethod: 'email',
    })
    .execute();
});

describe('PgUser2FaRepo', () => {
  it('activates 2FA and sets twoFactorEnabled to true', async () => {
    const jsonMock = vi.fn().mockResolvedValue({ recoveryCodes: ['abc'] });
    fetchMock.mockResolvedValueOnce({ status: 200, json: jsonMock });
    const body: UserActivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
    expect(result).toEqual({ recoveryCodes: ['abc'] });
    // Assert DB twoFactorEnabled is true
    const dbUser = await db
      .selectFrom('identity.users')
      .selectAll()
      .where('id', '=', userId.attributes.value)
      .executeTakeFirst();
    console.log('Post-activation user:', dbUser);
    expect(dbUser?.twoFactorEnabled).toBe(true);
  });

  it('throws if secret is missing for authenticator', async () => {
    const body: UserActivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'authenticator',
      email: 'testuser@example.com',
      code: '123456',
      secret: '',
    };
    await expect(repo.activate2Fa(body)).rejects.toThrow(
      'Secret is required for authenticator method',
    );
  });

  it('throws on non-200 response from activate2Fa', async () => {
    fetchMock.mockResolvedValueOnce({ status: 400 });
    const body: UserActivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    };
    await expect(repo.activate2Fa(body)).rejects.toThrow('Failed to activate 2FA');
  });

  it('deactivates 2FA and sets twoFactorEnabled to false', async () => {
    fetchMock.mockResolvedValueOnce({
      status: 200,
      json: vi.fn().mockResolvedValue({ recoveryCodes: ['abc'] }),
    });
    await repo.activate2Fa({
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    });
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi
        .fn()
        .mockResolvedValue({ user: { twoFactor: { methods: [{ id: 'mid', method: 'email' }] } } }),
    });
    fetchMock.mockResolvedValueOnce({ status: 200 });
    const body: UserDeactivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
    const body: UserDeactivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      code: '123456',
    };
    await expect(repo.deactivate2Fa(body)).rejects.toThrow('User not found in FusionAuth');
  });

  it('throws if 2FA is not enabled for user', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValue({ user: { twoFactor: { methods: [] } } }),
    });
    const body: UserDeactivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      code: '123456',
    };
    await expect(repo.deactivate2Fa(body)).rejects.toThrow('2FA is not enabled for this user');
  });

  it('throws if requested method is not enabled for user', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi
        .fn()
        .mockResolvedValue({ user: { twoFactor: { methods: [{ id: 'mid', method: 'sms' }] } } }),
    });
    const body: UserDeactivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      code: '123456',
    };
    await expect(repo.deactivate2Fa(body)).rejects.toThrow(
      'Requested 2FA method "email" is not enabled for this user',
    );
  });

  it('throws if deactivate fetch fails', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi
        .fn()
        .mockResolvedValue({ user: { twoFactor: { methods: [{ id: 'mid', method: 'email' }] } } }),
    });
    fetchMock.mockResolvedValueOnce({ status: 400 });
    const body: UserDeactivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      code: '123456',
    };
    await expect(repo.deactivate2Fa(body)).rejects.toThrow('Failed to deactivate 2FA');
  });

  it('send2FaCode returns Success on 200 response', async () => {
    fetchMock.mockResolvedValueOnce({ status: 200 });
    const body: User2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'testuser@example.com',
    };
    const result = await repo.send2FaCode(body);
    expect(result).toBe('Success');
  });

  it('send2FaCode throws on non-200 response', async () => {
    const textMock = vi.fn().mockResolvedValue('Bad Request');
    fetchMock.mockResolvedValueOnce({ status: 400, text: textMock });
    const body: User2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'testuser@example.com',
    };
    await expect(repo.send2FaCode(body)).rejects.toThrow(
      'Failed to send 2FA code: 400 Bad Request',
    );
  });

  it('does not activate 2FA if FusionAuth returns error', async () => {
    fetchMock.mockResolvedValueOnce({ status: 500 });
    const body: UserActivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
      json: vi.fn().mockResolvedValue({ recoveryCodes: ['abc'] }),
    });
    await repo.activate2Fa({
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
    fetchMock.mockResolvedValueOnce({ status: 500 });
    const body: UserDeactivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
    const jsonMock = vi.fn().mockResolvedValue({ recoveryCodes: ['abc'] });
    fetchMock.mockResolvedValueOnce({ status: 200, json: jsonMock });
    await repo.activate2Fa({
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    });
    // Try to activate again
    fetchMock.mockResolvedValueOnce({ status: 200, json: jsonMock });
    await repo.activate2Fa({
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
    const body: UserActivate2FaRequest = {
      tenantId: 'invalid-uuid',
      userId: 'invalid-uuid',
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    } as any;
    await expect(repo.activate2Fa(body)).rejects.toThrow();
  });

  it('throws on invalid UUIDs for deactivation', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false });
    const body: UserDeactivate2FaRequest = {
      tenantId: 'invalid-uuid',
      userId: 'invalid-uuid',
      method: 'email',
      code: '123456',
    } as any;
    await expect(repo.deactivate2Fa(body)).rejects.toThrow();
  });

  it('rolls back twoFactorEnabled and twoFactorMethod on activate2Fa error', async () => {
    // Force an error in the DB update by providing an invalid UUID
    const body: UserActivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: 'invalid-uuid' as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    };
    await expect(repo.activate2Fa(body)).rejects.toThrow();
    // Assert DB twoFactorEnabled is rolled back to false
    const dbUser = await db
      .selectFrom('identity.users')
      .selectAll()
      .where('id', '=', userId.attributes.value)
      .executeTakeFirst();
    expect(dbUser?.twoFactorEnabled).toBe(false);
    expect(dbUser?.twoFactorMethod).toBe('email');
  });

  it('rolls back twoFactorEnabled and twoFactorMethod on deactivate2Fa error', async () => {
    // First, activate 2FA
    fetchMock.mockResolvedValueOnce({
      status: 200,
      json: vi.fn().mockResolvedValue({ recoveryCodes: ['abc'] }),
    });
    await repo.activate2Fa({
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    });
    // Now, force an error in the DB update on deactivation
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi
        .fn()
        .mockResolvedValue({ user: { twoFactor: { methods: [{ id: 'mid', method: 'email' }] } } }),
    });
    fetchMock.mockResolvedValueOnce({ status: 500 });
    const body: UserDeactivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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

describe('PgUser2FaRepo', () => {
  it('activates 2FA and sets twoFactorEnabled to true', async () => {
    const jsonMock = vi.fn().mockResolvedValue({ recoveryCodes: ['abc'] });
    fetchMock.mockResolvedValueOnce({ status: 200, json: jsonMock });
    const body: UserActivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
    console.log('Pre-activation user:', preUser);
    expect(preUser).toBeDefined();
    const result = await repo.activate2Fa(body);
    expect(jsonMock).toHaveBeenCalled();
    expect(result).toEqual({ recoveryCodes: ['abc'] });
    // Assert DB twoFactorEnabled is true
    const dbUser = await db
      .selectFrom('identity.users')
      .selectAll()
      .where('id', '=', userId.attributes.value)
      .executeTakeFirst();
    console.log('Post-activation user:', dbUser);
    expect(dbUser?.twoFactorEnabled).toBe(true);
  });

  it('throws if secret is missing for authenticator', async () => {
    const body: UserActivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'authenticator',
      email: 'testuser@example.com',
      code: '123456',
      secret: '',
    };
    await expect(repo.activate2Fa(body)).rejects.toThrow(
      'Secret is required for authenticator method',
    );
  });

  it('throws on non-200 response from activate2Fa', async () => {
    fetchMock.mockResolvedValueOnce({ status: 400 });
    const body: UserActivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    };
    await expect(repo.activate2Fa(body)).rejects.toThrow('Failed to activate 2FA');
  });

  it('deactivates 2FA and sets twoFactorEnabled to false', async () => {
    // First, activate 2FA
    fetchMock.mockResolvedValueOnce({
      status: 200,
      json: vi.fn().mockResolvedValue({ recoveryCodes: ['abc'] }),
    });
    await repo.activate2Fa({
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    });
    // Now, mock FusionAuth user fetch and 2FA deactivation
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi
        .fn()
        .mockResolvedValue({ user: { twoFactor: { methods: [{ id: 'mid', method: 'email' }] } } }),
    });
    fetchMock.mockResolvedValueOnce({ status: 200 });
    const body: UserDeactivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
    const body: UserDeactivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      code: '123456',
    };
    await expect(repo.deactivate2Fa(body)).rejects.toThrow('User not found in FusionAuth');
  });

  it('throws if 2FA is not enabled for user', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValue({ user: { twoFactor: { methods: [] } } }),
    });
    const body: UserDeactivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      code: '123456',
    };
    await expect(repo.deactivate2Fa(body)).rejects.toThrow('2FA is not enabled for this user');
  });

  it('throws if requested method is not enabled for user', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi
        .fn()
        .mockResolvedValue({ user: { twoFactor: { methods: [{ id: 'mid', method: 'sms' }] } } }),
    });
    const body: UserDeactivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      code: '123456',
    };
    await expect(repo.deactivate2Fa(body)).rejects.toThrow(
      'Requested 2FA method "email" is not enabled for this user',
    );
  });

  it('throws if deactivate fetch fails', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi
        .fn()
        .mockResolvedValue({ user: { twoFactor: { methods: [{ id: 'mid', method: 'email' }] } } }),
    });
    fetchMock.mockResolvedValueOnce({ status: 400 });
    const body: UserDeactivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      code: '123456',
    };
    await expect(repo.deactivate2Fa(body)).rejects.toThrow('Failed to deactivate 2FA');
  });

  it('send2FaCode returns Success on 200 response', async () => {
    fetchMock.mockResolvedValueOnce({ status: 200 });
    const body: User2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'testuser@example.com',
    };
    const result = await repo.send2FaCode(body);
    expect(result).toBe('Success');
  });

  it('send2FaCode throws on non-200 response', async () => {
    const textMock = vi.fn().mockResolvedValue('Bad Request');
    fetchMock.mockResolvedValueOnce({ status: 400, text: textMock });
    const body: User2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'testuser@example.com',
    };
    await expect(repo.send2FaCode(body)).rejects.toThrow(
      'Failed to send 2FA code: 400 Bad Request',
    );
  });

  it('does not activate 2FA if FusionAuth returns error', async () => {
    fetchMock.mockResolvedValueOnce({ status: 500 });
    const body: UserActivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
      json: vi.fn().mockResolvedValue({ recoveryCodes: ['abc'] }),
    });
    await repo.activate2Fa({
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
    fetchMock.mockResolvedValueOnce({ status: 500 });
    const body: UserDeactivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
    const jsonMock = vi.fn().mockResolvedValue({ recoveryCodes: ['abc'] });
    fetchMock.mockResolvedValueOnce({ status: 200, json: jsonMock });
    await repo.activate2Fa({
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    });
    // Try to activate again
    fetchMock.mockResolvedValueOnce({ status: 200, json: jsonMock });
    await repo.activate2Fa({
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
    const body: UserActivate2FaRequest = {
      tenantId: 'invalid-uuid',
      userId: 'invalid-uuid',
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    } as any;
    await expect(repo.activate2Fa(body)).rejects.toThrow();
  });

  it('throws on invalid UUIDs for deactivation', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false });
    const body: UserDeactivate2FaRequest = {
      tenantId: 'invalid-uuid',
      userId: 'invalid-uuid',
      method: 'email',
      code: '123456',
    } as any;
    await expect(repo.deactivate2Fa(body)).rejects.toThrow();
  });

  it('rolls back twoFactorEnabled and twoFactorMethod on activate2Fa error', async () => {
    // Force an error in the DB update by providing an invalid UUID
    const body: UserActivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: 'invalid-uuid' as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    };
    await expect(repo.activate2Fa(body)).rejects.toThrow();
    // Assert DB twoFactorEnabled is rolled back to false
    const dbUser = await db
      .selectFrom('identity.users')
      .selectAll()
      .where('id', '=', userId.attributes.value)
      .executeTakeFirst();
    expect(dbUser?.twoFactorEnabled).toBe(false);
    expect(dbUser?.twoFactorMethod).toBe('email');
  });

  it('rolls back twoFactorEnabled and twoFactorMethod on deactivate2Fa error', async () => {
    // First, activate 2FA
    fetchMock.mockResolvedValueOnce({
      status: 200,
      json: vi.fn().mockResolvedValue({ recoveryCodes: ['abc'] }),
    });
    await repo.activate2Fa({
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'testuser@example.com',
      code: '123456',
    });
    // Now, force an error in the DB update on deactivation
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi
        .fn()
        .mockResolvedValue({ user: { twoFactor: { methods: [{ id: 'mid', method: 'email' }] } } }),
    });
    fetchMock.mockResolvedValueOnce({ status: 500 });
    const body: UserDeactivate2FaRequest = {
      tenantId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
      userId: userId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
