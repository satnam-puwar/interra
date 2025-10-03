import { describe, it, beforeEach, expect, vi } from 'vitest';
import { PgUser2FaRepo } from './pg-user-2fa.repo';
import type {
  User2FaRequest,
  UserActivate2FaRequest,
  UserDeactivate2FaRequest,
} from '@domain/interfaces/user-2fa-service';

// Mock fetch globally
const fetchMock = vi.fn();
global.fetch = fetchMock as any;

describe('PgUser2FaRepo', () => {
  let repo: PgUser2FaRepo;

  beforeEach(() => {
    process.env.EXTERNALAUTH_BASE_URL = 'http://localhost:1234';
    process.env.EXTERNALAUTH_CLIENT_ID = 'dummy-client-id';
    process.env.EXTERNALAUTH_CLIENT_SECRET = 'dummy-secret';
    process.env.EXTERNALAUTH_API_KEY = 'dummy-api-key';
    process.env.EXTERNALAUTH_REDIRECT_URI = 'http://localhost:1234/redirect';
    vi.resetAllMocks();
    repo = new PgUser2FaRepo();
    // config is private; do not access directly in tests
  });

  describe('send2FaCode', () => {
    it('returns Success on 200 response', async () => {
      fetchMock.mockResolvedValueOnce({ status: 200 });
      const body: User2FaRequest = {
        tenantId: 'tenant-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        userId: 'user-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        method: 'email',
        email: 'user@example.com',
      };
      const result = await repo.send2FaCode(body);
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:1234/api/two-factor/send',
        expect.objectContaining({ method: 'POST' }),
      );
      expect(result).toBe('Success');
    });
    it('throws on non-200 response', async () => {
      const textMock = vi.fn().mockResolvedValue('Bad Request');
      fetchMock.mockResolvedValueOnce({ status: 400, text: textMock });
      const body: User2FaRequest = {
        tenantId: 'tenant-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        userId: 'user-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        method: 'email',
        email: 'user@example.com',
      };
      await expect(repo.send2FaCode(body)).rejects.toThrow(
        'Failed to send 2FA code: 400 Bad Request',
      );
    });
  });

  describe('activate2Fa', () => {
    it('returns response.json() on 200', async () => {
      const jsonMock = vi.fn().mockResolvedValue({ recoveryCodes: ['abc'] });
      fetchMock.mockResolvedValueOnce({ status: 200, json: jsonMock });
      const body: UserActivate2FaRequest = {
        tenantId: 'tenant-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        userId: 'user-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        method: 'email',
        email: 'user@example.com',
        code: '123456',
      };
      const result = await repo.activate2Fa(body);
      expect(jsonMock).toHaveBeenCalled();
      expect(result).toEqual({ recoveryCodes: ['abc'] });
    });
    it('throws on non-200 response', async () => {
      fetchMock.mockResolvedValueOnce({ status: 400 });
      const body: UserActivate2FaRequest = {
        tenantId: 'tenant-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        userId: 'user-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        method: 'email',
        email: 'user@example.com',
        code: '123456',
      };
      await expect(repo.activate2Fa(body)).rejects.toThrow('Failed to activate 2FA');
    });
    it('throws if secret is missing for authenticator', async () => {
      const body: UserActivate2FaRequest = {
        tenantId: 'tenant-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        userId: 'user-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        method: 'authenticator',
        email: 'user@example.com',
        code: '123456',
        secret: '',
      };
      await expect(repo.activate2Fa(body)).rejects.toThrow(
        'Secret is required for authenticator method',
      );
    });
  });

  describe('deactivate2Fa', () => {
    it('throws if requested method is not enabled for user', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValue({
          user: { twoFactor: { methods: [{ id: 'mid', method: 'sms' }] } },
        }),
      });
      const body: UserDeactivate2FaRequest = {
        tenantId: 'tenant-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        userId: 'user-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        method: 'email',
        code: '123456',
      };
      await expect(repo.deactivate2Fa(body)).rejects.toThrow(
        'Requested 2FA method "email" is not enabled for this user',
      );
    });
    it('returns success if all steps pass', async () => {
      // Mock userData fetch
      fetchMock
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue({
            user: { twoFactor: { methods: [{ id: 'mid', method: 'email' }] } },
          }),
        })
        .mockResolvedValueOnce({ status: 200 });
      const body: UserDeactivate2FaRequest = {
        tenantId: 'tenant-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        userId: 'user-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        method: 'email',
        code: '123456',
      };
      const result = await repo.deactivate2Fa(body);
      expect(result).toBe('2Fa deactivated successfully');
      // Assert methodId is forwarded
      const [, [, deactivateInit]] = fetchMock.mock.calls;
      expect(JSON.parse(deactivateInit.body)).toEqual(expect.objectContaining({ methodId: 'mid' }));
    });
    it('throws if user not found', async () => {
      fetchMock.mockResolvedValueOnce({ ok: false });
      const body: UserDeactivate2FaRequest = {
        tenantId: 'tenant-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        userId: 'user-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        method: 'email',
        code: '123456',
      };
      await expect(repo.deactivate2Fa(body)).rejects.toThrow('User not found in FusionAuth');
    });
    it('throws if 2FA is not enabled', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValue({
          user: { twoFactor: { methods: [] } },
        }),
      });
      const body: UserDeactivate2FaRequest = {
        tenantId: 'tenant-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        userId: 'user-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        method: 'email',
        code: '123456',
      };
      await expect(repo.deactivate2Fa(body)).rejects.toThrow('2FA is not enabled for this user');
    });
    it('throws if deactivate fetch fails', async () => {
      fetchMock
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue({
            user: { twoFactor: { methods: [{ id: 'mid', method: 'email' }] } },
          }),
        })
        .mockResolvedValueOnce({ status: 400 });
      const body: UserDeactivate2FaRequest = {
        tenantId: 'tenant-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        userId: 'user-uuid' as `${string}-${string}-${string}-${string}-${string}`,
        method: 'email',
        code: '123456',
      };
      await expect(repo.deactivate2Fa(body)).rejects.toThrow('Failed to deactivate 2FA');
    });
  });
});
