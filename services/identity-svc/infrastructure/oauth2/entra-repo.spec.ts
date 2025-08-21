import { describe, it, beforeEach, expect, vi } from 'vitest';
import { EntraRepository } from './entra-repo';
import { UnauthorizedError } from '@intterra/errors';
import type { EntraAuthConfig } from './entra-config';

// Mock entra-config
vi.mock('./entra-config', () => ({
  getEntraAuthConfig: vi.fn().mockReturnValue({
    tenantId: 'test-tenant',
    clientId: 'test-client',
    clientSecret: 'test-secret',
    graphBaseUrl: 'https://graph.microsoft.com/v1.0',
  } as EntraAuthConfig),
}));

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch as any;

describe('EntraRepository', () => {
  let repo: EntraRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repo = new EntraRepository();
  });

  describe('getAccessToken', () => {
    it('should return access token when fetch is successful', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => Promise.resolve({ access_token: 'test-token' }),
      });

      // @ts-expect-error private method access
      const token = await repo.getAccessToken();

      expect(token).toBe('test-token');
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('oauth2/v2.0/token'),
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        }),
      );
    });

    it('should throw UnauthorizedError when fetch fails', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        statusText: 'Bad Request',
      });

      // @ts-expect-error private method access
      await expect(repo.getAccessToken()).rejects.toThrow(UnauthorizedError);
    });

    it('should throw UnauthorizedError on exception', async () => {
      mockFetch.mockRejectedValueOnce(new Error('network fail'));

      // @ts-expect-error private method access
      await expect(repo.getAccessToken()).rejects.toThrow(UnauthorizedError);
    });
  });

  describe('checkUserByEmail', () => {
    it('should return exists=false if no user found', async () => {
      // Mock access token
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => Promise.resolve({ access_token: 'test-token' }),
      });

      // Mock user search result
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => Promise.resolve(JSON.stringify({ value: [] })),
      });

      const result = await repo.checkUserByEmail('test@example.com');
      expect(result).toEqual({ exists: false });
    });

    it('should return user data if found', async () => {
      // Mock access token
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => Promise.resolve({ access_token: 'test-token' }),
      });

      // Mock Graph API response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () =>
          Promise.resolve(
            JSON.stringify({
              value: [
                { id: 'user-123', mail: 'test@example.com', userPrincipalName: 'test@example.com' },
              ],
            }),
          ),
      });

      const result = await repo.checkUserByEmail('test@example.com');
      expect(result).toEqual({
        exists: true,
        email: 'test@example.com',
        id: 'user-123',
      });
    });

    it('should throw UnauthorizedError if Graph returns 403', async () => {
      // Mock access token
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => Promise.resolve({ access_token: 'test-token' }),
      });

      // Mock forbidden response
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 403,
        text: async () => Promise.resolve('Forbidden'),
      });

      await expect(repo.checkUserByEmail('test@example.com')).rejects.toThrow(UnauthorizedError);
    });

    it('should throw UnauthorizedError if Graph returns non-ok status', async () => {
      // Mock access token
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => Promise.resolve({ access_token: 'test-token' }),
      });

      // Mock error response
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => Promise.resolve('Internal Error'),
      });

      await expect(repo.checkUserByEmail('test@example.com')).rejects.toThrow(UnauthorizedError);
    });

    it('should throw UnauthorizedError on exception', async () => {
      // Mock access token
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => Promise.resolve({ access_token: 'test-token' }),
      });

      // Force error on fetch
      mockFetch.mockRejectedValueOnce(new Error('network fail'));

      await expect(repo.checkUserByEmail('test@example.com')).rejects.toThrow(UnauthorizedError);
    });
  });
});
