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

  it('should derive username from email without @ as the full email string', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () =>
        Promise.resolve(
          JSON.stringify({
            user: { id: 'user-456', email: 'plaintext' },
          }),
        ),
    });

    const result = await repo.checkUserByEmail('plaintext');
    expect(result).toEqual({
      exists: true,
      id: 'user-456',
      email: 'plaintext',
      firstname: undefined,
      lastname: undefined,
      middlename: '',
      username: 'plaintext',
    });
  });

  it('should derive username as empty string when email is empty', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () =>
        Promise.resolve(
          JSON.stringify({
            user: { id: 'user-789', email: '' },
          }),
        ),
    });

    const result = await repo.checkUserByEmail('');
    expect(result).toEqual({
      exists: true,
      id: 'user-789',
      email: '',
      firstname: undefined,
      lastname: undefined,
      middlename: '',
      username: '',
    });
  });

  it('should handle null email by deriving username as null', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () =>
        Promise.resolve(
          JSON.stringify({
            user: { id: 'user-null', email: null },
          }),
        ),
    });

    const result = await repo.checkUserByEmail('test@example.com');
    expect(result).toEqual({
      exists: true,
      id: 'user-null',
      email: null,
      firstname: undefined,
      lastname: undefined,
      middlename: '',
      username: null,
    });
  });

  it('should handle undefined email by deriving username as undefined', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () =>
        Promise.resolve(
          JSON.stringify({
            user: { id: 'user-undefined' },
          }),
        ),
    });

    const result = await repo.checkUserByEmail('test@example.com');
    expect(result).toEqual({
      exists: true,
      id: 'user-undefined',
      email: undefined,
      firstname: undefined,
      lastname: undefined,
      middlename: '',
      username: undefined,
    });
  });
});
