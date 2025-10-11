import type { MockedObject, TestContext } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import staffRoutes from './staff';
import type { FastifyInstance } from 'fastify';
import { UUID } from '@intterra/shared-domain/value-objects';
import type {
  IUserService,
  IOauth2Service,
  IOauth2Repository,
  ITenantService,
  IEntraRepository,
  IGroupService,
  IRoleService,
  IModuleService,
  IStaffService,
  IUserMfaService,
} from '@domain/interfaces';
import { buildFastifyTestServer } from '../tests/server-factory';
import jwt from 'jsonwebtoken';
import type { AppTokenPayload } from '@intterra/http';
import type { IdentityServiceDIContainer } from 'di';

const jwtSecret = 'test-secret';
const value = new UUID();

// --- Extend Vitest Context ---
interface CustomTestContext extends TestContext {
  userPayload: AppTokenPayload;
}

function createMockUserPayload(): AppTokenPayload {
  return {
    sessionId: 'test-session',
    userId: new UUID(),
    externalAuthUserId: value.attributes.value,
    iat: Math.floor(Date.now() / 1000),
    tenantId: new UUID(),
    roles: ['user'],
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
    sendForgotPasswordLink: vi.fn(),
  };
  const mockExternalAuthRepo: IOauth2Repository = {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn(),
    createAuthExternalStaff: vi.fn(),
    updateAuthExternalUserEmail: vi.fn(),
    deleteAuthExternalUser: vi.fn(),
    sendForgotPasswordUrl: vi.fn(),
    verifyUserPassword: vi.fn(),
    changeUserPassword: vi.fn(),
  };
  const mockTenantService: ITenantService = {
    createTenant: vi.fn(),
    getTenantById: vi.fn(),
    updateTenant: vi.fn(),
    setTenantStatus: vi.fn(),
    setTenantModuleStatus: vi.fn(),
    getTenantModules: vi.fn(),
    searchTenantsWithModules: vi.fn(),
    setTenantPublicStatus: vi.fn(),
  };
  const mockGroupService: MockedObject<IGroupService> = {
    createGroup: vi.fn(),
    deleteGroup: vi.fn(),
    getGroupById: vi.fn(),
    updateGroup: vi.fn(),
    getGroupsByTenantId: vi.fn(),
    getGroupMembers: vi.fn(),
    addUsersToGroup: vi.fn(),
    removeUserFromGroup: vi.fn(),
  };

  const mockEntraAuthRepo: MockedObject<IEntraRepository> = {
    checkUserByEmail: vi.fn(),
  };
  const mockRoleService: MockedObject<IRoleService> = {
    getRolesPaginated: vi.fn(),
    getRoleById: vi.fn(),
  };
  const moduleService: MockedObject<IModuleService> = {
    getAllModules: vi.fn(),
    getModuleById: vi.fn(),
  };
  const mockStaffService: MockedObject<IStaffService> = {
    createStaff: vi.fn(),
  };
  const mockUserMfaService: MockedObject<IUserMfaService> = {
    addMfa: vi.fn(),
    getMfaByUserId: vi.fn(),
  };
  const diContainer = {
    userService,
    externalUserService: mockExternalUserService,
    externalAuthRepo: mockExternalAuthRepo,
    tenantService: mockTenantService,
    groupService: mockGroupService,
    entraUserService,
    entraAuthRepo: mockEntraAuthRepo,
    roleService: mockRoleService,
    moduleService: moduleService,
    staffService: mockStaffService,
    userMfaService: mockUserMfaService,
    authorizationService: {} as any,
    authorizationManagementService: {} as any,
    passwordPolicy: {} as any,
    invitationService: {} as any,
    termsAndConditionsService: {} as any,
    notificationService: {} as any,
  } as IdentityServiceDIContainer;

  fastify.decorate('diContainer', diContainer);
  fastify.decorateRequest('diContainer', {
    getter: () => diContainer,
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
  let staffService: MockedObject<IStaffService>;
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
      deleteUser: vi.fn(),
    };
    entraUserService = {
      checkUserExists: vi.fn(),
    };
    staffService = {
      createStaff: vi.fn(),
    };
    context.userPayload = createMockUserPayload();
    fastify = buildFastifyWithUserService(userService, entraUserService, context.userPayload);

    await fastify.ready();
  });

  describe('GET /', () => {
    it<CustomTestContext>('returns minimal Entra DTO with authId', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);

      // Mock entra lookup success with extra spaces to verify trimming
      const entraId = '6ed83ba3-da61-429c-b34d-d564df2d8173';
      entraUserService.checkUserExists.mockResolvedValue({
        exists: true,
        id: ` ${entraId} `,
        email: 'jane.smith@example.com',
        firstname: 'jane',
        lastname: 'Smith',
      });

      const res = await fastify.inject({
        method: 'GET',
        url: '/?email=jane.smith@example.com',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body).toEqual({
        email: 'jane.smith@example.com',
        firstName: 'jane',
        lastName: 'Smith',
        authId: entraId,
      });
    });

    it<CustomTestContext>('returns 404 when Entra user not found or missing external ID', async ({
      userPayload,
    }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);

      // Case: exists false
      entraUserService.checkUserExists.mockResolvedValue({ exists: false, id: null });

      const res = await fastify.inject({
        method: 'GET',
        url: '/?email=missing@example.com',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({
        message: expect.stringMatching(/not found in Microsoft Entra ID|missing external ID/i),
      });
    });
  });

  describe('POST /', () => {
    it<CustomTestContext>('returns 404 when email does not exist in Entra', async ({
      userPayload,
    }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);

      // Mock entraUserService to return no match
      entraUserService.checkUserExists.mockResolvedValue({ exists: false, id: null });

      const payload = {
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane.smith@example.com',
        username: 'janesmith',
        phoneNumber: '+1987654321',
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

      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({
        message: expect.stringContaining('not found in Microsoft Entra ID'),
      });

      // Ensure staffService.createStaff is never called
      expect(staffService.createStaff).not.toHaveBeenCalled();
    });
    it<CustomTestContext>('returns 404 if email not found in Entra', async ({ userPayload }) => {
      userService.getUserByEmail.mockResolvedValue(null);
      entraUserService.checkUserExists.mockResolvedValue({ exists: false });

      const token = generateAuthToken(userPayload.userId.attributes.value);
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
