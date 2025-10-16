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
import { NotFoundError } from '@intterra/errors';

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
  staffService: MockedObject<IStaffService>,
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
    sendAccountStatusEmail: vi.fn(),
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
  // Use the provided staffService mock so tests can control behavior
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
    staffService,
    userMfaService: mockUserMfaService,
    user2FaService: {} as any,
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
  // Provide a minimal principal so tenantResolutionMiddleware can resolve tenant without auth plugins
  fastify.decorateRequest('principal', {
    getter: () => ({
      authenticated: true,
      userId: userPayload.userId,
      tenantId: userPayload.tenantId,
    }),
  } as any);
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
    } as unknown as MockedObject<IStaffService>;
    context.userPayload = createMockUserPayload();
    fastify = buildFastifyWithUserService(
      userService,
      staffService,
      entraUserService,
      context.userPayload,
    );

    await fastify.ready();
  });

  describe('POST /', () => {
    it<CustomTestContext>('returns 404 when staffService reports Entra email missing', async ({
      userPayload,
    }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      // Mock service to throw NotFoundError as it would when Entra check fails
      staffService.createStaff.mockRejectedValue(
        new NotFoundError(
          'User with email jane.smith@example.com not found in Microsoft Entra ID or missing external ID',
        ),
      );

      const payload = {
        email: 'jane.smith@example.com',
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

      // Ensure staffService.createStaff was called
      expect(staffService.createStaff).toHaveBeenCalledTimes(1);
    });
    it<CustomTestContext>('returns 404 if staffService rejects for missing Entra email', async ({
      userPayload,
    }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);

      staffService.createStaff.mockRejectedValue(
        new NotFoundError('User with email notfound@example.com not found in Microsoft Entra ID'),
      );

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: { email: 'notfound@example.com' },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(404);
      const error = JSON.parse(res.body);
      expect(error.message).toMatch(/not found in Microsoft Entra ID/i);
      expect(staffService.createStaff).toHaveBeenCalledTimes(1);
    });
  });
});
