import type { UserAttributes } from '@domain/entities/user';
import { User } from '@domain/entities/user';
import type { IGroupService, IOauth2Repository, IOauth2Service, ITenantService, IUserService } from '@domain/interfaces';
import type { AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../tests/server-factory';
import userRoutes from './users';

const jwtSecret = 'f2a6f8b9e1c4d7e0a3b5c7d9e2f4a6b8c0d2e4f6a8b0c2d4e6f8a0b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d3e5f7a9b';

const value = new UUID();

// Helper to create a mock user
function createMockUser(overrides: Partial<UserAttributes> = {}): User {
  return new User(
    {
      authId: value,
      tenantId: new UUID(),
      firstName: 'John',
      middleName: null,
      lastName: 'Doe',
      email: 'john.doe@example.com',
      username: 'johndoe',
      isActive: true,
      ...overrides,
    },
    {
      id: new UUID(),
      createdAt: new Date('2024-01-01T00:00:00.000Z'),
      updatedAt: new Date('2024-01-01T00:00:00.000Z'),
      createdBy: new UUID(),
      updatedBy: new UUID()
    }
  );
}

function createMockUserPayload(): AppTokenPayload {
  return {
    sessionId: 'test-session',
    userId: new UUID(),
    externalAuthUserId: value.attributes.value,
    iat: Math.floor(Date.now() / 1000),
    tenantId: new UUID(),
    roles: []
  };
}

function generateAuthToken(userId: UUID): string {
  return jwt.sign(
    {
      sessionId: 'test-session',
      userId: userId.attributes.value,
      externalAuthUserId: value.attributes.value,
      iat: Math.floor(Date.now() / 1000)
    },
    jwtSecret
  );
}

// Helper to create a Fastify instance with mocked DI
function buildFastifyWithUserService(
  userService: MockedObject<IUserService>,
  userPayload: AppTokenPayload
): FastifyInstance {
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
    setTenantStatus: vi.fn(),
    setTenantModuleStatus: vi.fn(),
    getTenantModules: vi.fn(),
    searchTenantsWithModules: vi.fn()
  };
  const mockGroupService: MockedObject<IGroupService> = {
    createGroup: vi.fn(),
    deleteGroup: vi.fn(),
    getGroupById: vi.fn(),
    getGroupsByTenantId: vi.fn()
  };

  const mockAuthorizationService = {
    can: vi.fn(),
    enforceOrThrow: vi.fn()
  };

  fastify.decorate('diContainer', {
    userService,
    externalUserService: mockExternalUserService,
    externalAuthRepo: mockExternalAuthRepo,
    tenantService: mockTenantService,
    groupService: mockGroupService,
    authorizationService: mockAuthorizationService
  });
  fastify.decorateRequest('diContainer', {
    getter: () => ({
      userService,
      externalUserService: mockExternalUserService,
      externalAuthRepo: mockExternalAuthRepo,
      tenantService: mockTenantService,
      groupService: mockGroupService,
      authorizationService: mockAuthorizationService
    })
  });
  fastify.decorateRequest('userPayload', {
    getter: () => userPayload,
  });
  fastify.register(userRoutes);
  return fastify;
}

describe('user routes', () => {
  let userService: MockedObject<IUserService>;
  let fastify: FastifyInstance;

  beforeEach(async (context: { userPayload: AppTokenPayload }) => {
    userService = {
      createUser: vi.fn(),
      getUserById: vi.fn(),
      getUserByEmail: vi.fn(),
      updateUser: vi.fn(),
      setUserStatus: vi.fn()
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

      expect(res.statusCode).toBe(200);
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
          authId: callArgs.authId,
          isActive: true,
          createdBy: userId,
          updatedBy: userId
        })
      );

      // Verify authId exists (even if empty)
      expect(callArgs).toHaveProperty('authId');
    });

    it('validates required fields', async () => {
      const testFastify = buildFastifyWithUserService(userService, {} as AppTokenPayload);
      await testFastify.ready();
      const userId = new UUID();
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
      const userId = new UUID();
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
      const userId = new UUID();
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
  });
});

