import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import jwt from 'jsonwebtoken';
import type { FastifyRequest, FastifyReply } from 'fastify';

// ---- Mock Redis and RedisManager ----
const mockRedisGet = vi.fn().mockResolvedValue('exists');
const mockRedisConnect = vi.fn().mockResolvedValue(undefined);
const mockRedisOn = vi.fn();

const redisClientMock = {
  connect: mockRedisConnect,
  get: mockRedisGet,
  isOpen: false,
  on: mockRedisOn,
};

vi.mock('redis', () => ({
  createClient: vi.fn(() => redisClientMock),
}));

// Helper to (re)load the module after setting env & resetting cache
import type * as CustomAuthMiddleware from './public-auth-middleware';

async function loadMiddleware(): Promise<typeof CustomAuthMiddleware> {
  // Ensure a fresh import so the module reads current env and uses our hoisted mocks
  vi.resetModules();
  return await import('./public-auth-middleware'); // dynamic import
}

describe('publicAuthMiddleware (success paths)', () => {
  const fakeReply = {} as FastifyReply;
  const SECRET = 'test-secret';

  beforeEach(() => {
    // Set env BEFORE importing the module so the cached jwtSecret is correct
    process.env['JWT-SECRET'] = SECRET;
    // Optional: set a fake redis URL; not required but keeps logs quiet
    process.env.REDIS_URL = 'redis://localhost:6379';
    // Reset spies and set Redis client state
    mockRedisConnect.mockClear();
    mockRedisGet.mockClear().mockResolvedValue('exists');
    redisClientMock.isOpen = true; // Simulate connected state to avoid connection logic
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
    expect(mockRedisGet).not.toHaveBeenCalled();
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
    expect(mockRedisGet).toHaveBeenCalledTimes(1);
    expect(mockRedisGet).toHaveBeenCalledWith(`accessToken:${token}`);
    expect(req.userPayload).toEqual(expect.objectContaining(payload));
  });
  it('rejects when Redis does not contain the token (revoked)', async () => {
    mockRedisGet.mockResolvedValueOnce(null);
    const { publicAuthMiddleware } = await loadMiddleware();

    const payload = { userId: 'abc', email: 'a@b.com' };
    const token = jwt.sign(payload, SECRET);

    const req = {
      routeOptions: { config: {} },
      headers: { authorization: `Bearer ${token}` },
    } as unknown as FastifyRequest;

    await expect(publicAuthMiddleware(req, fakeReply)).rejects.toThrowError(
      'Access token is not valid or has been revoked',
    );
  });

  it('should allow request to proceed when Redis throws an error (fallback behavior)', async () => {
    mockRedisGet.mockRejectedValueOnce(new Error('Redis connection failed'));
    const { publicAuthMiddleware } = await loadMiddleware();

    const payload = { userId: 'fallback-user', email: 'fallback@example.com' };
    const token = jwt.sign(payload, SECRET);

    const req = {
      routeOptions: { config: {} },
      headers: { authorization: `Bearer ${token}` },
    } as unknown as FastifyRequest;

    // Should not throw error and should proceed with JWT validation only
    await expect(publicAuthMiddleware(req, fakeReply)).resolves.toBeUndefined();
    expect(req.userPayload).toEqual(expect.objectContaining(payload));
    expect(mockRedisGet).toHaveBeenCalledWith(`accessToken:${token}`);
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
