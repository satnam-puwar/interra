import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import jwt from 'jsonwebtoken';
import type { FastifyRequest, FastifyReply } from 'fastify';

// ---- Hoisted Redis mock & shared client spy ----
const redisClientMock = {
  connect: vi.fn().mockResolvedValue(undefined),
  get: vi.fn().mockResolvedValue('exists'),
};

vi.mock('redis', () => ({
  createClient: vi.fn(() => redisClientMock),
}));

//Helper to (re)load the module after setting env & resetting cache
import type * as CustomAuthMiddleware from './custom-auth-middleware';

async function loadMiddleware(): Promise<typeof CustomAuthMiddleware> {
  // Ensure a fresh import so the module reads current env and uses our hoisted mocks
  vi.resetModules();
  return await import('./custom-auth-middleware'); // dynamic import
}

describe('publicAuthMiddleware (success paths)', () => {
  const fakeReply = {} as FastifyReply;
  const SECRET = 'test-secret';

  beforeEach(() => {
    // Set env BEFORE importing the module so the cached jwtSecret is correct
    process.env['JWT-SECRET'] = SECRET;
    // Optional: set a fake redis URL; not required but keeps logs quiet
    process.env.REDIS_URL = 'redis://localhost:6379';
    // Reset spies
    redisClientMock.connect.mockClear();
    redisClientMock.get.mockClear();
  });

  afterEach(() => {
    delete process.env['JWT-SECRET'];
    delete process.env.REDIS_URL;
  });

  it('should skip auth when route config has skipAuth', async () => {
    const { publicAuthMiddleware } = await loadMiddleware();

    const req = {
      routeOptions: { config: { skipAuth: true } },
      headers: {}, // no Authorization on purpose
    } as unknown as FastifyRequest;

    await expect(publicAuthMiddleware(req, fakeReply)).resolves.toBeUndefined();
    expect(req.userPayload).toBeUndefined();
    // redis should not be consulted in skip path
    expect(redisClientMock.get).not.toHaveBeenCalled();
  });

  it('should verify token and set userPayload', async () => {
    const { publicAuthMiddleware } = await loadMiddleware();

    const payload = { userId: '123', email: 'test@example.com' };
    const token = jwt.sign(payload, SECRET);

    const req = {
      routeOptions: { config: { skipAuth: false } },
      headers: { authorization: `Bearer ${token}` },
    } as unknown as FastifyRequest;

    await publicAuthMiddleware(req, fakeReply);

    expect(req.userPayload).toEqual(expect.objectContaining(payload));
  });

  it('should consult Redis and accept when key exists', async () => {
    const { publicAuthMiddleware } = await loadMiddleware();

    const payload = { userId: 'abc', email: 'a@b.com' };
    const token = jwt.sign(payload, SECRET);

    const req = {
      routeOptions: { config: {} },
      headers: { authorization: `Bearer ${token}` },
    } as unknown as FastifyRequest;

    await publicAuthMiddleware(req, fakeReply);

    // Ensure Redis was queried with the expected key
    expect(redisClientMock.get).toHaveBeenCalledTimes(1);
    expect(redisClientMock.get).toHaveBeenCalledWith(`accessToken:${token}`);
    expect(req.userPayload).toEqual(expect.objectContaining(payload));
  });
  it('rejects when Redis does not contain the token (revoked)', async () => {
    redisClientMock.get.mockResolvedValueOnce(null);
    const { publicAuthMiddleware } = await loadMiddleware();

    const payload = { userId: 'abc', email: 'a@b.com' };
    const token = jwt.sign(payload, SECRET);

    const req = {
      routeOptions: { config: {} },
      headers: { authorization: `Bearer ${token}` },
    } as unknown as FastifyRequest;

    await expect(publicAuthMiddleware(req, fakeReply)).rejects.toThrowError(
      'Authentication failed',
    );
  });
});

describe('getAuthenticatedPublicUser (success path)', () => {
  it('returns userPayload when present', async () => {
    const { getAuthenticatedPublicUser } = await loadMiddleware();

    const req = {
      userPayload: { userId: 'u1', email: 'u1@example.com' },
    } as unknown as FastifyRequest;

    const result = getAuthenticatedPublicUser(req);
    expect(result).toEqual({ userId: 'u1', email: 'u1@example.com' });
  });
});
