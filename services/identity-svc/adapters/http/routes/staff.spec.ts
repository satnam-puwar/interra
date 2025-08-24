import type { MockedObject, TestContext } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import staffRoutes from './staff';
import type { FastifyInstance } from 'fastify';
import type { UserAttributes } from '@domain/entities/user';
import { User } from '@domain/entities/user';
import { UUID } from '@intterra/shared-domain/value-objects';
import type {
  IUserService,
  IOauth2Service,
  IOauth2Repository,
  ITenantService,
  IEmailService,
  IEntraRepository,
  IGroupService,
  IRoleService,
  IModuleService,
} from '@domain/interfaces';
import { buildFastifyTestServer } from '../tests/server-factory';
import jwt from 'jsonwebtoken';
import type { AppTokenPayload } from '@intterra/http';

const jwtSecret = 'test-secret';
const value = new UUID();

// --- Extend Vitest Context ---
interface CustomTestContext extends TestContext {
  userPayload: AppTokenPayload;
}

// --- Helper ---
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
      phoneNumber: '+1234567890',
      isActive: true,
      ...overrides,
    },
    {
      id: new UUID(),
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: new UUID(),
      updatedBy: new UUID(),
    },
  );
}

function createMockUserPayload(): AppTokenPayload {
  return {
    sessionId: 'test-session',
    userId: new UUID().attributes.value,
    externalAuthUserId: value.attributes.value,
    iat: Math.floor(Date.now() / 1000),
    tenantId: new UUID().attributes.value,
  };
}

function generateAuthToken(userId: string): string {
  return jwt.sign(
    {
      sessionId: 'test-session',
      userId: { attributes: { value: userId } },
      externalAuthUserId: value.attributes.value,
      iat: Math.floor(Date.now() / 1000),
    },
    jwtSecret,
  );
}

function buildFastifyWithUserService(
  userService: MockedObject<IUserService>,
  entraUserService: { checkUserExists: ReturnType<typeof vi.fn> },
  userPayload: AppTokenPayload,
): FastifyInstance {
  const fastify = buildFastifyTestServer();
  const mockExternalUserService: IOauth2Service = {
    externalAuthUrl: vi.fn(),
    handleCallback: vi.fn(),
    externalAuthUserCreate: vi.fn(),
  };
  const mockExternalAuthRepo: IOauth2Repository = {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn(),
  };
  const mockTenantService: ITenantService = {
    createTenant: vi.fn(),
    getTenantById: vi.fn(),
    updateTenant: vi.fn(),
    setTenantStatus: vi.fn(),
    setTenantModuleStatus: vi.fn(),
    getTenantModules: vi.fn(),
    searchTenantsWithModules: vi.fn(),
  };
  const mockGroupService: MockedObject<IGroupService> = {
    createGroup: vi.fn(),
    deleteGroup: vi.fn(),
    getGroupById: vi.fn(),
    updateGroup: vi.fn(),
    getGroupsByTenantId: vi.fn(),
  };
  const mockEmailService: MockedObject<IEmailService> = {
    sendEmail: vi.fn(),
    getTemplateString: vi.fn(),
  };

  const mockEntraAuthRepo: MockedObject<IEntraRepository> = {
    checkUserByEmail: vi.fn(),
  };
  const mockRoleService: MockedObject<IRoleService> = {
    getRolesByTenantId: vi.fn(),
  };
  const moduleService: MockedObject<IModuleService> = {
    getAllModules: vi.fn(),
    getModuleById: vi.fn(),
  };
  fastify.decorate('diContainer', {
    userService,
    externalUserService: mockExternalUserService,
    externalAuthRepo: mockExternalAuthRepo,
    tenantService: mockTenantService,
    groupService: mockGroupService,
    emailService: mockEmailService,
    entraUserService,
    entraAuthRepo: mockEntraAuthRepo,
    roleService: mockRoleService,
    moduleService: moduleService,
  });
  fastify.decorateRequest('diContainer', {
    getter: () => ({
      userService,
      externalUserService: mockExternalUserService,
      externalAuthRepo: mockExternalAuthRepo,
      tenantService: mockTenantService,
      groupService: mockGroupService,
      emailService: mockEmailService,
      entraUserService,
      entraAuthRepo: mockEntraAuthRepo,
      roleService: mockRoleService,
      moduleService: moduleService,
    }),
  });
  fastify.decorateRequest('userPayload', {
    getter: () => userPayload,
  });
  fastify.register(staffRoutes);
  return fastify;
}

// --- Tests ---
describe('staff routes', () => {
  let userService: MockedObject<IUserService>;
  let entraUserService: { checkUserExists: ReturnType<typeof vi.fn> };
  let fastify: FastifyInstance;

  beforeEach<CustomTestContext>(async context => {
    userService = {
      createUser: vi.fn(),
      getUserById: vi.fn(),
      getUserByEmail: vi.fn(),
      updateUser: vi.fn(),
      setUserStatus: vi.fn(),
      getUsers: vi.fn(),
    };
    entraUserService = {
      checkUserExists: vi.fn(),
    };

    context.userPayload = createMockUserPayload();
    fastify = buildFastifyWithUserService(userService, entraUserService, context.userPayload);

    await fastify.ready();
  });

  describe('POST /', () => {
    it<CustomTestContext>('creates a user successfully when email not in DB and exists in Entra', async ({
      userPayload,
    }) => {
      const mockUser = createMockUser();
      const entraId = new UUID().attributes.value;
      userService.getUserByEmail.mockResolvedValue(null);
      entraUserService.checkUserExists.mockResolvedValue({ exists: true, id: entraId });
      userService.createUser.mockResolvedValue(mockUser);

      const token = generateAuthToken(userPayload.userId);

      const payload = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john.doe@example.com',
        username: 'johndoe',
        phoneNumber: '+1234567890',
        password: 'password123',
        tenantId: new UUID().attributes.value,
        roleIds: [new UUID().attributes.value],
        groupIds: [new UUID().attributes.value],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(201);
      expect(userService.createUser).toHaveBeenCalled();
      const createArg = userService.createUser.mock.calls[0]?.[0];
      expect(createArg?.authId).toBe(entraId);
    });

    it<CustomTestContext>('returns 409 if email already exists in DB', async ({ userPayload }) => {
      userService.getUserByEmail.mockResolvedValue(createMockUser());
      const token = generateAuthToken(userPayload.userId);

      const payload = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'duplicate@example.com',
        username: 'johndoe',
        phoneNumber: '+1234567890',
        password: 'password123',
        tenantId: new UUID().attributes.value,
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(409);
      const error = JSON.parse(res.body);
      expect(error.message).toMatch(/already exists/i);
    });

    it<CustomTestContext>('returns 404 if email not found in Entra', async ({ userPayload }) => {
      userService.getUserByEmail.mockResolvedValue(null);
      entraUserService.checkUserExists.mockResolvedValue({ exists: false });

      const token = generateAuthToken(userPayload.userId);
      const payload = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'notfound@example.com',
        username: 'johndoe',
        phoneNumber: '+1234567890',
        password: 'password123',
        tenantId: new UUID().attributes.value,
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(404);
      const error = JSON.parse(res.body);
      expect(error.message).toMatch(/not found in Microsoft Entra ID/i);
    });
  });
});
