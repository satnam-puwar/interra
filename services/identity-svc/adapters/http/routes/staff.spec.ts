import type { MockedObject, TestContext } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import staffRoutes from './staff';
import type { FastifyInstance } from 'fastify';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, BadValueError } from '@intterra/errors';

// Partial mock to override getAuthenticatedUser only
vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});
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
  IStaffTenantRepository,
} from '@domain/interfaces';
import { buildFastifyTestServer } from '../tests/server-factory';
import jwt from 'jsonwebtoken';
import type { AppTokenPayload } from '@intterra/http';
import type { IdentityServiceDIContainer } from 'di';

const jwtSecret = 'test-secret';
const value = new UUID();
process.env.JWT_SECRET = jwtSecret;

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
  staffService: MockedObject<IStaffService>,
): FastifyInstance {
  const fastify = buildFastifyTestServer();
  const mockExternalUserService: IOauth2Service = {
    externalAuthUrl: vi.fn(),
    getLogoutUrl: vi.fn(),
    handleCallback: vi.fn(),
    externalAuthUserCreate: vi.fn(),
    sendForgotPasswordLink: vi.fn(),
  };
  const mockExternalAuthRepo: MockedObject<IOauth2Repository> = {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    getLogoutUrl: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn(),
    createAuthExternalStaff: vi.fn(),
    updateAuthExternalUserEmail: vi.fn(),
    deleteAuthExternalUser: vi.fn(),
    sendForgotPasswordUrl: vi.fn(),
    verifyUserPassword: vi.fn(),
    changeUserPassword: vi.fn(),
    sendAccountStatusEmail: vi.fn(),
    createExternalTenant: vi.fn(),
    deleteExternalTenant: vi.fn(),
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
  const mockStaffTenantRepo: MockedObject<IStaffTenantRepository> = {
    save: vi.fn(),
    getAllTenantsAndUpdateStaffTenantTable: vi.fn(),
    saveStaffTenant: vi.fn(),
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
    staffService,
    userMfaService: mockUserMfaService,
    user2FaService: {} as any,
    authorizationService: {} as any,
    authorizationManagementService: {} as any,
    passwordPolicy: {} as any,
    invitationService: {} as any,
    termsAndConditionsService: {} as any,
    notificationService: {} as any,
    staffTenantRepo: mockStaffTenantRepo as any,
  } as IdentityServiceDIContainer;

  fastify.decorate('diContainer', diContainer);
  fastify.decorateRequest('diContainer', {
    getter: () => diContainer,
  });
  fastify.decorateRequest('userPayload', {
    getter: () => userPayload,
  });

  // Decorate request with principal for tenant resolution middleware
  fastify.decorateRequest('principal', {
    getter: () => ({
      authenticated: true,
      userId: userPayload.userId,
      tenantId: userPayload.tenantId,
    }),
  });

  fastify.register(staffRoutes);
  return fastify;
}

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
      assignTenantsToStaff: vi.fn(),
    } as any;
    context.userPayload = createMockUserPayload();

    // Mock getAuthenticatedUser to return the userPayload
    const { getAuthenticatedUser } = await import('@intterra/http');
    (getAuthenticatedUser as any).mockReturnValue(context.userPayload);

    fastify = buildFastifyWithUserService(
      userService,
      entraUserService,
      context.userPayload,
      staffService,
    );

    await fastify.ready();
  });

  describe('POST /', () => {
    it<CustomTestContext>('creates staff with selectAll true', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const now = new Date();
      const mockUser = {
        id: new UUID(),
        createdAt: now,
        updatedAt: now,
        createdBy: userPayload.userId,
        updatedBy: userPayload.userId,
        attributes: {
          authId: new UUID(),
          tenantId: userPayload.tenantId,
          firstName: 'Jane',
          middleName: null,
          lastName: 'Smith',
          email: 'jane.smith@example.com',
          username: 'jane.smith@example.com',
          phoneNumber: null,
          isActive: true,
        },
        roles: [
          {
            id: new UUID(),
            attributes: {
              name: 'Admin',
              description: 'Administrator role',
            },
          },
        ],
        tenants: [
          {
            id: new UUID(),
            attributes: {
              name: 'Test Tenant',
              contactEmail: 'contact@testtenant.com',
            },
          },
        ],
      };

      staffService.createStaff.mockResolvedValue(mockUser as any);

      const payload = {
        email: 'jane.smith@example.com',
        selectAll: true,
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(201);
      const body = JSON.parse(res.body);
      expect(body.roles).toBeDefined();
      expect(body.tenants).toBeDefined();
      expect(body.tenants).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: expect.any(String),
            name: expect.any(String),
            email: expect.any(String),
          }),
        ]),
      );
      expect(staffService.createStaff).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'jane.smith@example.com',
          selectAll: true,
        }),
        expect.anything(),
      );
    });

    it<CustomTestContext>('creates staff with specific tenantIds', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const now = new Date();
      const tenantIds = [new UUID().attributes.value, new UUID().attributes.value];
      const mockUser = {
        id: new UUID(),
        createdAt: now,
        updatedAt: now,
        createdBy: userPayload.userId,
        updatedBy: userPayload.userId,
        attributes: {
          authId: new UUID(),
          tenantId: userPayload.tenantId,
          firstName: 'John',
          middleName: null,
          lastName: 'Doe',
          email: 'john.doe@example.com',
          username: 'john.doe@example.com',
          phoneNumber: null,
          isActive: true,
        },
        roles: [
          {
            id: new UUID(),
            attributes: {
              name: 'User',
              description: 'Standard user role',
            },
          },
        ],
        tenants: [
          {
            id: new UUID(),
            attributes: {
              name: 'Tenant One',
              contactEmail: 'contact@tenantone.com',
            },
          },
          {
            id: new UUID(),
            attributes: {
              name: 'Tenant Two',
              contactEmail: 'contact@tenanttwo.com',
            },
          },
        ],
      };

      staffService.createStaff.mockResolvedValue(mockUser as any);

      const payload = {
        email: 'john.doe@example.com',
        selectAll: false,
        tenantIds,
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(201);
      const body = JSON.parse(res.body);
      expect(body.roles).toHaveLength(1);
      expect(body.tenants).toHaveLength(2);
      expect(body.tenants[0]).toMatchObject({
        id: expect.any(String),
        name: expect.any(String),
        email: expect.any(String),
      });
      expect(staffService.createStaff).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'john.doe@example.com',
          selectAll: false,
          tenantIds: expect.arrayContaining(
            tenantIds.map(tid => expect.objectContaining({ attributes: { value: tid } })),
          ),
        }),
        expect.anything(),
      );
    });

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
        selectAll: false,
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
        payload: { email: 'notfound@example.com', selectAll: false },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(404);
      const error = JSON.parse(res.body);
      expect(error.message).toMatch(/not found in Microsoft Entra ID/i);
      expect(staffService.createStaff).toHaveBeenCalledTimes(1);
    });
  });

  describe('PUT /:userId/tenant', () => {
    it<CustomTestContext>('assigns tenants to staff (success)', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const userId = new UUID().attributes.value;
      const tenantIds = [new UUID().attributes.value, new UUID().attributes.value];

      // Mock service response
      const now = new Date();
      staffService.assignTenantsToStaff.mockResolvedValue(
        tenantIds.map(tid => ({
          id: { attributes: { value: new UUID().attributes.value } },
          createdAt: now,
          updatedAt: now,
          createdBy: { attributes: { value: userPayload.userId.attributes.value } },
          updatedBy: { attributes: { value: userPayload.userId.attributes.value } },
          attributes: {
            userId: { attributes: { value: userId } },
            tenantId: { attributes: { value: tid } },
            isActive: true,
          },
        })) as any,
      );

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${userId}/tenant`,
        headers: { authorization: `Bearer ${token}` },
        payload: { selectAll: false, tenantIds },
      });
      // debug output removed once stable
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(tenantIds.length);
      expect(staffService.assignTenantsToStaff).toHaveBeenCalledWith(
        {
          userId: expect.objectContaining({ attributes: { value: userId } }),
          tenantIds: expect.arrayContaining(
            tenantIds.map(tid => expect.objectContaining({ attributes: { value: tid } })),
          ),
          selectAll: false,
        },
        expect.anything(),
      );
      // Basic shape checks
      expect(body[0]).toHaveProperty('id');
      expect(body[0]).toHaveProperty('attributes');
      expect(body[0].attributes).toMatchObject({ userId, isActive: true });
    });

    it<CustomTestContext>('returns 404 when user not found', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const userId = new UUID().attributes.value;
      const tenantIds = [new UUID().attributes.value];
      staffService.assignTenantsToStaff.mockRejectedValue(new NotFoundError('User not found'));

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${userId}/tenant`,
        headers: { authorization: `Bearer ${token}` },
        payload: { selectAll: false, tenantIds },
      });

      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({ message: expect.stringMatching(/user not found/i) });
    });

    it<CustomTestContext>('validates body - empty tenantIds array', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const userId = new UUID().attributes.value;
      staffService.assignTenantsToStaff.mockRejectedValue(new BadValueError('Tenant not selected'));

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${userId}/tenant`,
        headers: { authorization: `Bearer ${token}` },
        payload: { selectAll: false, tenantIds: [] },
      });

      expect(res.statusCode).toBe(400);
      const body = res.json();
      expect(body).toHaveProperty('message');
      // generic validation error OK; schema library may not list specific field
      expect(body.message).toMatch(/tenant/i);
    });
  });
});
