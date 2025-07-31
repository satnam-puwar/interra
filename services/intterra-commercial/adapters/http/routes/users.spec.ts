import { describe, it, beforeEach, expect, vi } from 'vitest';
import userRoutes from './users';
import type { FastifyInstance } from 'fastify';
import type { UserAttributes } from '@domain/entities/user';
import { User } from '@domain/entities/user';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IUserService, IOauth2Service, IOauth2Repository, ITenantService } from '@domain/interfaces';
import { buildFastifyTestServer } from '../tests/server-factory';
import jwt from 'jsonwebtoken';
import { globalAuthMiddleware, type AppTokenPayload } from '@intterra/http';

const jwtSecret = 'f2a6f8b9e1c4d7e0a3b5c7d9e2f4a6b8c0d2e4f6a8b0c2d4e6f8a0b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d3e5f7a9b';

// Helper to create a mock user
function createMockUser(overrides: Partial<UserAttributes> = {}): User {
  return new User(
    {
      authId: new UUID(),
      tenantId: new UUID(),
      firstName: 'John',
      middleName: null,
      lastName: 'Doe',
      email: 'john.doe@example.com',
      username: 'johndoe',
      mfaName: null,
      mfaEnabled: false,
      isSystemApplicationUser: false,
      isActive: true,
      createdBy: 'system',
      ...overrides,
    },
    new UUID(),
    new Date('2024-01-01T00:00:00.000Z'),
    new Date('2024-01-01T00:00:00.000Z')
  );
}

function createMockUserPayload(): AppTokenPayload {
  return {
    sessionId: 'test-session',
    userId: new UUID().attributes.value,
    externalAuthUserId: 'external-id',
    isSystemApplicationUser: false,
    iat: Math.floor(Date.now() / 1000)
  };
}

function generateAuthToken(userId: string): string {
  return jwt.sign(
    {
      sessionId: 'test-session',
      userId: { attributes: { value: userId } },
      externalAuthUserId: 'external-id',
      isSystemApplicationUser: false,
      iat: Math.floor(Date.now() / 1000)
    },
    jwtSecret
  );
}

interface MockUserService extends IUserService {
  createUser: ReturnType<typeof vi.fn>;
  getUserById: ReturnType<typeof vi.fn>;
  getUserByEmail: ReturnType<typeof vi.fn>;
  updateUser: ReturnType<typeof vi.fn>;
  activateUser: ReturnType<typeof vi.fn>;
  deactivateUser: ReturnType<typeof vi.fn>;
  createUserWithRolesAndGroups: ReturnType<typeof vi.fn>;
}

// Helper to create a Fastify instance with mocked DI
function buildFastifyWithUserService(userService: MockUserService, userPayload: AppTokenPayload): FastifyInstance {
  const fastify = buildFastifyTestServer();
  const mockExternalUserService: IOauth2Service = {
    externalAuthUrl: vi.fn(),
    handleCallback: vi.fn(),
    externalAuthUserCreate: vi.fn()
  };
  const mockExternalAuthRepo: IOauth2Repository = {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn()
  };
  const mockTenantService: ITenantService = {
    createTenant: vi.fn(),
    getTenantById: vi.fn(),
    updateTenant: vi.fn(),
    activateTenant: vi.fn(),
    deactivateTenant: vi.fn(),
    activateTenantModule: vi.fn(),
    deactivateTenantModule: vi.fn(),
    getTenantModules: vi.fn(),
    searchTenantsWithModules: vi.fn()
  };

  fastify.decorate('diContainer', {
    userService,
    externalUserService: mockExternalUserService,
    externalAuthRepo: mockExternalAuthRepo,
    tenantService: mockTenantService
  });
  fastify.decorateRequest('diContainer', {
    getter: () => ({
      userService,
      externalUserService: mockExternalUserService,
      externalAuthRepo: mockExternalAuthRepo,
      tenantService: mockTenantService
    })
  });
  fastify.decorateRequest('userPayload', {
    getter: () => userPayload,
  });
  fastify.register(userRoutes);
  return fastify;
}

function buildFastifyWithAuthMiddleware(): FastifyInstance {
  const fastify = buildFastifyTestServer();
  const mockUserService: MockUserService = {
    createUser: vi.fn(),
    getUserById: vi.fn(),
    getUserByEmail: vi.fn(),
    updateUser: vi.fn(),
    activateUser: vi.fn(),
    deactivateUser: vi.fn(),
    createUserWithRolesAndGroups: vi.fn(),
  };

  const mockExternalUserService: IOauth2Service = {
    externalAuthUrl: vi.fn(),
    handleCallback: vi.fn(),
    externalAuthUserCreate: vi.fn()
  };
  const mockExternalAuthRepo: IOauth2Repository = {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn()
  };
  const mockTenantService: ITenantService = {
    createTenant: vi.fn(),
    getTenantById: vi.fn(),
    updateTenant: vi.fn(),
    activateTenant: vi.fn(),
    deactivateTenant: vi.fn(),
    activateTenantModule: vi.fn(),
    deactivateTenantModule: vi.fn(),
    getTenantModules: vi.fn(),
    searchTenantsWithModules: vi.fn()
  };

  // Decorate the request with userPayload (initially undefined)
  fastify.decorateRequest('userPayload', undefined);

  fastify.decorate('diContainer', {
    userService: mockUserService,
    externalUserService: mockExternalUserService,
    externalAuthRepo: mockExternalAuthRepo,
    tenantService: mockTenantService
  });
  fastify.decorateRequest('diContainer', {
    getter: () => ({
      userService: mockUserService,
      externalUserService: mockExternalUserService,
      externalAuthRepo: mockExternalAuthRepo,
      tenantService: mockTenantService
    })
  });

  // Register the auth middleware like in your real server
  fastify.addHook('onRequest', globalAuthMiddleware);

  fastify.register(userRoutes);
  return fastify;
}

describe('user routes', () => {
  let userService: MockUserService;
  let fastify: FastifyInstance;

  beforeEach(async (context: { userPayload: AppTokenPayload }) => {
    userService = {
      createUser: vi.fn(),
      getUserById: vi.fn(),
      getUserByEmail: vi.fn(),
      updateUser: vi.fn(),
      activateUser: vi.fn(),
      deactivateUser: vi.fn(),
      createUserWithRolesAndGroups: vi.fn(),
    };
    // TODO: create a method to create an AppTokenPayload
    context.userPayload = createMockUserPayload();
    fastify = buildFastifyWithUserService(userService, context.userPayload);

    await fastify.ready();
  });

  describe('POST /', () => {
    it('creates a user', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      // const { userPayload, token } = createUserPayloadAndToken();

      // Rebuild fastify with this specific userPayload
      fastify = buildFastifyWithUserService(userService, userPayload);
      await fastify.ready();
      const mockUser = createMockUser({
        email: 'john.doe@example.com',
        username: 'johndoe',
        firstName: 'John',
        lastName: 'Doe'
      });

      userService.createUser.mockResolvedValue(mockUser);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const payload = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john.doe@example.com',
        username: 'johndoe',
        password: 'password123',
        tenantId: new UUID().attributes.value,
        roleIds: [new UUID().attributes.value],
        groupIds: [new UUID().attributes.value]
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`
        }
      });

      expect(res.statusCode).toBe(201);
      expect(userService.createUser).toHaveBeenCalledTimes(1);

      // Get the actual call arguments
      const [[callArgs]] = userService.createUser.mock.calls;

      // Verify the important fields
      expect(callArgs).toEqual(
        expect.objectContaining({
          email: 'john.doe@example.com',
          firstName: 'John',
          lastName: 'Doe',
          username: 'johndoe',
          password: 'password123',
          tenantId: payload.tenantId,
          roleIds: payload.roleIds,
          groupIds: payload.groupIds,
          createdBy: userId
        })
      );

      // Verify authId exists (even if empty)
      expect(callArgs).toHaveProperty('authId');
    });

    it('returns 401 without authentication', async () => {
      const testFastify = buildFastifyWithAuthMiddleware();
      await testFastify.ready();

      const payload = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john.doe@example.com',
        username: 'johndoe',
        password: 'password123',
        tenantId: new UUID().attributes.value,
        roleIds: [new UUID().attributes.value],
        groupIds: [new UUID().attributes.value]
      };

      const res = await testFastify.inject({
        method: 'POST',
        url: '/',
        payload
      });

      expect(res.statusCode).toBe(401);
      expect(JSON.parse(res.body).message).toMatch(/authorization header is missing/i);
    });

    it('validates required fields', async () => {
      const testFastify = buildFastifyWithAuthMiddleware();
      await testFastify.ready();
      const userId = new UUID().attributes.value;
      const token = generateAuthToken(userId);

      const invalidPayload = {
        firstName: 'John'
        // Missing required fields
      };

      const res = await testFastify.inject({
        method: 'POST',
        url: '/',
        payload: invalidPayload,
        headers: {
          authorization: `Bearer ${token}`
        }
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('validates email format', async () => {
      const userId = new UUID().attributes.value;
      const token = generateAuthToken(userId);

      const payload = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'invalid-email',
        username: 'johndoe',
        password: 'password123',
        tenantId: new UUID().attributes.value
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`
        }
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('validates UUID format for tenantId', async () => {
      const userId = new UUID().attributes.value;
      const token = generateAuthToken(userId);

      const payload = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john.doe@example.com',
        username: 'johndoe',
        password: 'password123',
        tenantId: 'invalid-uuid'
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`
        }
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('handles service errors appropriately', async () => {
      const userId = new UUID().attributes.value;
      const token = generateAuthToken(userId);

      userService.createUserWithRolesAndGroups.mockRejectedValue(new Error('Service error'));

      const payload = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john.doe@example.com',
        username: 'johndoe',
        password: 'password123',
        tenantId: new UUID().attributes.value
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`
        }
      });

      expect(res.statusCode).toBe(500);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });
  });


});

