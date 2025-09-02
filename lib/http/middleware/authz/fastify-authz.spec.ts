import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorHandlerPlugin } from '../../plugins';
import fastifyAuthz from './fastify-authz';
import type { AuthzRequirement, IAuthConfig } from './fastify-authz.types';

// Mocks and stubs
const user1Id = 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d';
const tenant1Id = '67498291-cd19-4d59-a9a9-826c467812de';

const mockPrincipal: Principal = {
  authenticated: true,
  userId: new UUID(user1Id),
  tenantId: new UUID(tenant1Id),
};
const mockAuthorizationService = {
  can: vi.fn().mockResolvedValue(true),
  enforceOrThrow: vi.fn().mockResolvedValue(undefined),
};

const defaultAuthConfig: IAuthConfig = {
  allowAnonymous: false,
  requires: [
    {
      action: 'read',
      resource: {
        kind: 'document',
        id: 'document-id',
        tenant: tenant1Id,
      },
    } as AuthzRequirement,
  ],
  mode: 'all',
};

describe('fastify-authz plugin', () => {
  let fastify: FastifyInstance = Fastify();

  beforeEach(() => {
    fastify = Fastify();
    fastify.setErrorHandler(errorHandlerPlugin);
    mockAuthorizationService.can.mockClear();
  });

  afterEach(async () => {
    await fastify.close();
  });

  it('should allow access if authorizationService.can returns true', async () => {
    await fastify.register(fastifyAuthz, {
      authorizationService: mockAuthorizationService,
      getPrincipal: () => mockPrincipal,
    });

    fastify.get(
      '/allowed',
      {
        config: { auth: defaultAuthConfig },
      },
      async (_req: FastifyRequest, _reply: FastifyReply) => {
        return { ok: true };
      },
    );
    const res = await fastify.inject({ method: 'GET', url: '/allowed' });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ ok: true });
    expect(mockAuthorizationService.can).toHaveBeenCalled();
  });

  it('should deny access if authorizationService.can returns false', async () => {
    mockAuthorizationService.can.mockResolvedValueOnce(false);
    await fastify.register(fastifyAuthz, {
      authorizationService: mockAuthorizationService,
      getPrincipal: () => mockPrincipal,
    });
    fastify.get(
      '/forbidden',
      {
        config: { auth: defaultAuthConfig },
      },
      async (_req: FastifyRequest, _reply: FastifyReply) => {
        return { ok: true };
      },
    );
    const res = await fastify.inject({ method: 'GET', url: '/forbidden' });
    expect(res.statusCode).toBe(403);
    expect(res.json().message).toMatch(/not authorized/i);
  });

  it('should skip authz if route config is missing', async () => {
    await fastify.register(fastifyAuthz, {
      authorizationService: mockAuthorizationService,
      getPrincipal: () => mockPrincipal,
    });

    fastify.get('/no-authz', async (_req: FastifyRequest, _reply: FastifyReply) => {
      return { ok: true };
    });
    const res = await fastify.inject({ method: 'GET', url: '/no-authz' });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ ok: true });
  });

  it('should skip authz if allowAnonymous is true', async () => {
    await fastify.register(fastifyAuthz, {
      authorizationService: mockAuthorizationService,
      getPrincipal: () => ({ ...mockPrincipal, authenticated: false }),
    });

    fastify.get(
      '/anon',
      {
        config: { auth: { ...defaultAuthConfig, allowAnonymous: true } },
      },
      async (_req: FastifyRequest, _reply: FastifyReply) => {
        return { ok: true };
      },
    );
    const res = await fastify.inject({ method: 'GET', url: '/anon' });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ ok: true });
  });

  it('should return 401 if principal is not authenticated', async () => {
    await fastify.register(fastifyAuthz, {
      authorizationService: mockAuthorizationService,
      getPrincipal: () => ({ ...mockPrincipal, authenticated: false }),
    });

    fastify.get(
      '/unauthenticated',
      {
        config: { auth: defaultAuthConfig },
      },
      async (_req: FastifyRequest, _reply: FastifyReply) => {
        return { ok: true };
      },
    );
    const res = await fastify.inject({ method: 'GET', url: '/unauthenticated' });
    expect(res.statusCode).toBe(401);
    expect(res.json().message).toMatch(/not authenticated/i);
  });

  it('should throw ConfigurationError if authorizationService is missing', async () => {
    // @ts-expect-error
    fastify.register(fastifyAuthz, {});
    await expect(fastify.ready()).rejects.toThrow(/authorizationService/);
  });

  it('should handle resource as a function', async () => {
    const resourceFn = vi.fn().mockReturnValue('dynamic-resource');
    await fastify.register(fastifyAuthz, {
      authorizationService: mockAuthorizationService,
      getPrincipal: () => mockPrincipal,
    });
    fastify.get(
      '/resource-fn',
      {
        config: {
          auth: { ...defaultAuthConfig, requires: [{ action: 'read', resource: resourceFn }] },
        },
      },
      async (_req: FastifyRequest, _reply: FastifyReply) => {
        return { ok: true };
      },
    );
    const res = await fastify.inject({ method: 'GET', url: '/resource-fn' });
    expect(res.statusCode).toBe(200);
    expect(resourceFn).toHaveBeenCalled();
    expect(mockAuthorizationService.can).toHaveBeenCalledWith(
      mockPrincipal,
      'read',
      'dynamic-resource',
      expect.any(String),
    );
  });

  it('should handle mode="any" and allow if any requirement passes', async () => {
    mockAuthorizationService.can.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await fastify.register(fastifyAuthz, {
      authorizationService: mockAuthorizationService,
      getPrincipal: () => mockPrincipal,
    });
    fastify.get(
      '/any-mode',
      {
        config: {
          auth: {
            ...defaultAuthConfig,
            mode: 'any',
            requires: [
              {
                action: 'read',
                resource: {
                  kind: 'document',
                  id: 'document-id',
                  tenant: tenant1Id,
                },
              },
              {
                action: 'write',
                resource: {
                  kind: 'document-2',
                  id: 'document-id-2',
                  tenant: tenant1Id,
                },
              },
            ],
          },
        },
      },
      async (_req: FastifyRequest, _reply: FastifyReply) => {
        return { ok: true };
      },
    );
    const res = await fastify.inject({ method: 'GET', url: '/any-mode' });
    expect(res.statusCode).toBe(200);
  });

  it('should handle mode="all" and deny if any requirement fails', async () => {
    mockAuthorizationService.can.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await fastify.register(fastifyAuthz, {
      authorizationService: mockAuthorizationService,
      getPrincipal: () => mockPrincipal,
    });

    fastify.get(
      '/all-mode',
      {
        config: {
          auth: {
            ...defaultAuthConfig,
            mode: 'all',
            requires: [
              {
                action: 'read',
                resource: {
                  kind: 'document',
                  id: 'document-id',
                  tenant: tenant1Id,
                },
              },
              {
                action: 'write',
                resource: {
                  kind: 'document-2',
                  id: 'document-id-2',
                  tenant: tenant1Id,
                },
              },
            ],
          },
        },
      },
      async (_req: FastifyRequest, _reply: FastifyReply) => {
        return { ok: true };
      },
    );
    const res = await fastify.inject({ method: 'GET', url: '/all-mode' });
    expect(res.statusCode).toBe(403);
  });

  it('should log and deny if resource function throws', async () => {
    const resourceFn = vi.fn().mockImplementation(() => {
      throw new Error('fail');
    });

    await fastify.register(fastifyAuthz, {
      authorizationService: mockAuthorizationService,
      getPrincipal: () => mockPrincipal,
    });

    fastify.get(
      '/resource-error',
      {
        config: {
          auth: { ...defaultAuthConfig, requires: [{ action: 'read', resource: resourceFn }] },
        },
      },
      async (_req: FastifyRequest, _reply: FastifyReply) => {
        return { ok: true };
      },
    );
    const res = await fastify.inject({ method: 'GET', url: '/resource-error' });
    expect(res.statusCode).toBe(403);
    expect(res.json().message).toMatch(/not authorized/i);
  });
});
