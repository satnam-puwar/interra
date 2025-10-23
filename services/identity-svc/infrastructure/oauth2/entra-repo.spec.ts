import { describe, it, beforeEach, expect, vi } from 'vitest';
import { EntraRepository } from './entra-repo';
import type { ExternalauthConfig } from './oauth2-config';

// Mock config
vi.mock('./oauth2-config', () => ({
  getExternalauthConfig: vi.fn().mockReturnValue({
    baseUrl: 'https://mock-fusionauth.io',
    apiKey: 'test-api-key',
  } as ExternalauthConfig),
}));

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch as any;

describe('EntraRepository (Success Cases Only)', () => {
  let repo: EntraRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repo = new EntraRepository();
  });

  it('should return exists=false if FusionAuth returns 404', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      text: async () => Promise.resolve(''),
    });

    const result = await repo.checkUserByEmail('notfound@example.com');
    expect(result).toEqual({ exists: false });
  });

  it('should return exists=false if user is undefined', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => Promise.resolve(JSON.stringify({ user: undefined })),
    });

    const result = await repo.checkUserByEmail('undefined@example.com');
    expect(result).toEqual({ exists: false });
  });

  it('should return exists=false if user is null', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => Promise.resolve(JSON.stringify({ user: null })),
    });

    const result = await repo.checkUserByEmail('null@example.com');
    expect(result).toEqual({ exists: false });
  });

  it('should return exists=true with user details if user exists', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () =>
        Promise.resolve(
          JSON.stringify({
            user: { id: 'user-123', email: 'found@example.com' },
          }),
        ),
    });

    const result = await repo.checkUserByEmail('found@example.com');
    expect(result).toEqual({
      exists: true,
      id: 'user-123',
      email: 'found@example.com',
      firstname: undefined,
      lastname: undefined,
      middlename: '',
      username: 'found',
    });
  });
});
