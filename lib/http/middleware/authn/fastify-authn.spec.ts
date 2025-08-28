import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import jwt from 'jsonwebtoken';
import type { MockInstance } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorHandlerPlugin } from '../../plugins';
import fastifyAuthn from './fastify-authn';
import type { AppTokenPayload, AppTokenPayloadDTO } from './fastify-authn.types';

const TEST_SECRET = 'test-secret';
const VALID_TOKEN = 'valid.jwt.token';
const EXPIRED_TOKEN = 'expired.jwt.token';
const INVALID_TOKEN = 'invalid.jwt.token';

const user1Id = '550e8400-e29b-41d4-a716-446655440000';
const tenant1Id = '67498291-cd19-4d59-a9a9-826c467812de';

const validJwtPayload: AppTokenPayloadDTO = {
  userId: user1Id,
  tenantId: tenant1Id,
  email: 'fake@example.com',
  sessionId: 'session',
  externalAuthUserId: 'external',
  iat: 123,
  roles: ['user'],
};

const validUserPayload: AppTokenPayload = {
  userId: new UUID(user1Id),
  tenantId: new UUID(tenant1Id),
  email: 'fake@example.com',
  sessionId: 'session',
  externalAuthUserId: 'external',
  iat: 123,
  roles: ['user'],
};

describe('fastify-authn plugin', () => {
  let fastify: FastifyInstance;
  let verifySpy: MockInstance;

  beforeEach(() => {
    fastify = Fastify();
    // Set custom error handler plugin for handling errors
    fastify.setErrorHandler(errorHandlerPlugin);
    verifySpy = vi.spyOn(jwt, 'verify');
  });

  afterEach(async () => {
    verifySpy.mockRestore();
    await fastify.close();
  });

  it('should skip auth if ignoreRoute returns true', async () => {
    await fastify.register(fastifyAuthn, {
      jwtSecret: TEST_SECRET,
      ignoreRoute: () => true,
    });
    fastify.get('/skip', async (_req: FastifyRequest, _reply: FastifyReply) => {
      return { ok: true };
    });
    await fastify.ready(); // Ensure Fastify is ready before injecting
    const res = await fastify.inject({ method: 'GET', url: '/skip' });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ ok: true });
  });

  it('should skip auth if route config allows anonymous (no header)', async () => {
    await fastify.register(fastifyAuthn, { jwtSecret: TEST_SECRET });
    fastify.get(
      '/anon',
      {
        config: { auth: { allowAnonymous: true } },
      },
      async (_req: FastifyRequest, _reply: FastifyReply) => {
        return { ok: true };
      },
    );
    const res = await fastify.inject({ method: 'GET', url: '/anon' });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ ok: true });
  });

  it('should skip auth if route config allows anonymous (with header)', async () => {
    await fastify.register(fastifyAuthn, { jwtSecret: TEST_SECRET });
    fastify.get(
      '/anon2',
      {
        config: { auth: { allowAnonymous: true } },
      },
      async (_req: FastifyRequest, _reply: FastifyReply) => {
        return { ok: true };
      },
    );
    const res = await fastify.inject({
      method: 'GET',
      url: '/anon2',
      headers: { Authorization: 'Bearer ' + VALID_TOKEN },
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ ok: true });
  });

  it('should return 401 if Authorization header is missing', async () => {
    await fastify.register(fastifyAuthn, { jwtSecret: TEST_SECRET });
    fastify.get('/protected', async (_req: FastifyRequest, _reply: FastifyReply) => {
      return { ok: true };
    });
    const res = await fastify.inject({ method: 'GET', url: '/protected' });
    expect(res.statusCode).toBe(401);
    expect(res.json().message).toMatch(/Authorization header is missing/);
  });

  it('should return 401 if Authorization header is not Bearer', async () => {
    await fastify.register(fastifyAuthn, { jwtSecret: TEST_SECRET });
    fastify.get('/protected2', async (_req: FastifyRequest, _reply: FastifyReply) => {
      return { ok: true };
    });
    const res = await fastify.inject({
      method: 'GET',
      url: '/protected2',
      headers: { Authorization: 'Basic abc' },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().message).toMatch(/Authorization header must start with Bearer/);
  });

  it('should return 401 if token is expired', async () => {
    verifySpy.mockImplementation(() => {
      throw new jwt.TokenExpiredError('jwt expired', new Date());
    });
    await fastify.register(fastifyAuthn, { jwtSecret: TEST_SECRET });
    fastify.get('/expired', async (_req: FastifyRequest, _reply: FastifyReply) => {
      return { ok: true };
    });
    const res = await fastify.inject({
      method: 'GET',
      url: '/expired',
      headers: { Authorization: 'Bearer ' + EXPIRED_TOKEN },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().message).toMatch(/Access token has expired/);
  });

  it('should return 401 if token is invalid', async () => {
    verifySpy.mockImplementation(() => {
      throw new jwt.JsonWebTokenError('invalid');
    });
    await fastify.register(fastifyAuthn, { jwtSecret: TEST_SECRET });
    fastify.get('/invalid', async (_req: FastifyRequest, _reply: FastifyReply) => {
      return { ok: true };
    });
    const res = await fastify.inject({
      method: 'GET',
      url: '/invalid',
      headers: { Authorization: 'Bearer ' + INVALID_TOKEN },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().message).toMatch(/Invalid access token/);
  });

  it('should return 401 for generic jwt verify error', async () => {
    verifySpy.mockImplementation(() => {
      throw new Error('fail');
    });
    await fastify.register(fastifyAuthn, { jwtSecret: TEST_SECRET });
    fastify.get('/fail', async (_req: FastifyRequest, _reply: FastifyReply) => {
      return { ok: true };
    });
    const res = await fastify.inject({
      method: 'GET',
      url: '/fail',
      headers: { Authorization: 'Bearer ' + INVALID_TOKEN },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().message).toMatch(/Authentication failed/);
  });

  it('should populate request.userPayload for valid token', async () => {
    verifySpy.mockImplementation(() => validJwtPayload);
    await fastify.register(fastifyAuthn, { jwtSecret: TEST_SECRET });
    fastify.get('/ok', async (req: FastifyRequest, _reply: FastifyReply) => {
      expect(req.userPayload).toEqual(validUserPayload);
      return { ok: true };
    });
    const res = await fastify.inject({
      method: 'GET',
      url: '/ok',
      headers: { Authorization: 'Bearer ' + VALID_TOKEN },
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ ok: true });
  });

  it('should return 401 if validateToken returns false', async () => {
    verifySpy.mockImplementation(() => validJwtPayload);
    await fastify.register(fastifyAuthn, {
      jwtSecret: TEST_SECRET,
      validateToken: () => false,
    });
    fastify.get('/invalid-payload', async (_req: FastifyRequest, _reply: FastifyReply) => {
      return { ok: true };
    });
    const res = await fastify.inject({
      method: 'GET',
      url: '/invalid-payload',
      headers: { Authorization: 'Bearer ' + VALID_TOKEN },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().message).toMatch(/Invalid token payload/);
  });

  it('should call custom validateToken and respect its result', async () => {
    verifySpy.mockImplementation(() => validJwtPayload);
    const validateToken = vi.fn().mockReturnValue(true);
    await fastify.register(fastifyAuthn, {
      jwtSecret: TEST_SECRET,
      validateToken,
    });
    fastify.get('/custom-validate', async (req: FastifyRequest, _reply: FastifyReply) => {
      expect(validateToken).toHaveBeenCalled();
      expect(req.userPayload).toEqual(validUserPayload);
      return { ok: true };
    });
    const res = await fastify.inject({
      method: 'GET',
      url: '/custom-validate',
      headers: { Authorization: 'Bearer ' + VALID_TOKEN },
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ ok: true });
  });

  it('should not set userPayload if token is invalid or validateToken fails', async () => {
    verifySpy.mockImplementation(() => validJwtPayload);
    await fastify.register(fastifyAuthn, {
      jwtSecret: TEST_SECRET,
      validateToken: () => false,
    });
    fastify.get('/no-userpayload', async (req: FastifyRequest, _reply: FastifyReply) => {
      expect(req.userPayload).toBeUndefined();
      return { ok: true };
    });
    const res = await fastify.inject({
      method: 'GET',
      url: '/no-userpayload',
      headers: { Authorization: 'Bearer ' + VALID_TOKEN },
    });
    expect(res.statusCode).toBe(401);
  });
});
