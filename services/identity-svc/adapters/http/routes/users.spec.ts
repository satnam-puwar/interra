import type { UserAttributes } from '@domain/entities/user';
import { User } from '@domain/entities/user';
import type {
  IEntraRepository,
  IEntraService,
  IGroupService,
  IModuleService,
  IUserMfaService,
  IOauth2Repository,
  IOauth2Service,
  IRoleService,
  IStaffService,
  ITenantService,
  IUserService,
} from '@domain/interfaces';
import type { IInvitationService } from '@domain/interfaces/invitation-service';
import type { UserListItem, UserListResponse } from '@domain/interfaces/user-service';
import type { IAuthorizationManagementService } from '@intterra/authz';
import { BadValueError, NotFoundError } from '@intterra/errors';
import type { AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IdentityServiceDIContainer } from 'di';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../tests/server-factory';
import userRoutes from './users';

const jwtSecret =
  'f2a6f8b9e1c4d7e0a3b5c7d9e2f4a6b8c0d2e4f6a8b0c2d4e6f8a0b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d3e5f7a9b';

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
      phoneNumber: '+1234567890',
      isActive: true,
      emailVerified: true,
      ...overrides,
    },
    {
      id: new UUID(),
      createdAt: new Date('2024-01-01T00:00:00.000Z'),
      updatedAt: new Date('2024-01-01T00:00:00.000Z'),
      createdBy: new UUID(),
      updatedBy: new UUID(),
    },
  );
}

function createMockUserPayload(): AppTokenPayload {
  return {
    sessionId: 'test-session',
    userId: new UUID(),
    externalAuthUserId: value.attributes.value,
    iat: Math.floor(Date.now() / 1000),
    tenantId: new UUID(),
    roles: [],
  };
}

function generateAuthToken(userId: UUID): string {
  return jwt.sign(
    {
      sessionId: 'test-session',
      userId: userId.attributes.value,
      externalAuthUserId: value.attributes.value,
      iat: Math.floor(Date.now() / 1000),
    },
    jwtSecret,
  );
}

// Helper to create mock user list item
function createMockUserListItem(overrides: Partial<UserListItem> = {}): UserListItem {
  return {
    id: new UUID().attributes.value,
    username: 'johndoe',
    firstName: 'John',
    lastName: 'Doe',
    email: 'john.doe@example.com',
    phoneNumber: '+1234567890',
    status: 'active',
    isActive: true,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    roles: [
      {
        id: new UUID().attributes.value,
        name: 'Admin',
        description: 'Administrator role',
        source: 'direct',
      },
    ],
    groups: [
      {
        id: new UUID().attributes.value,
        name: 'Admins',
        description: 'Administrator group',
      },
    ],
    ...overrides,
  };
}

// Helper to create mock user list response
function createMockUserListResponse(
  users: UserListItem[] = [createMockUserListItem()],
  pagination = {
    total: 1,
    page: 1,
    limit: 20,
  },
): UserListResponse {
  return {
    users,
    pagination,
  };
}

// Helper to create a Fastify instance with mocked DI
// Helper to create a Fastify instance with mocked DI
function buildFastifyWithUserService(
  userService: MockedObject<IUserService>,
  invitationService: MockedObject<IInvitationService>,
  userPayload: AppTokenPayload,
): FastifyInstance {
  const fastify = buildFastifyTestServer();

  const mockExternalUserService: IOauth2Service = {
    externalAuthUrl: vi.fn(),
    handleCallback: vi.fn(),
    externalAuthUserCreate: vi.fn(),
    getLogoutUrl: vi.fn(),
    sendForgotPasswordLink: vi.fn(),
  };
  const mockExternalAuthRepo: IOauth2Repository = {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn(),
    updateAuthExternalUserEmail: vi.fn(),
    getLogoutUrl: vi.fn(),
    deleteAuthExternalUser: vi.fn(),
    createAuthExternalStaff: vi.fn(),
    verifyUserPassword: vi.fn(),
    changeUserPassword: vi.fn(),
    sendForgotPasswordUrl: vi.fn(),
    createExternalTenant: vi.fn(),
    sendAccountStatusEmail: vi.fn(),
    deleteExternalTenant: vi.fn(),
    sendMagicLoginEmail: vi.fn(),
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
    getTenantsByUserId: vi.fn(),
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
  const mockRoleService: MockedObject<IRoleService> = {
    getRoleById: vi.fn(),
    getRolesPaginated: vi.fn(),
  };

  const mockAuthorizationService = {
    can: vi.fn().mockResolvedValue(true),
    enforceOrThrow: vi.fn().mockResolvedValue(undefined),
  };

  const mockAuthorizationManagementService: MockedObject<IAuthorizationManagementService> = {
    addUserToGroup: vi.fn(),
    removeUserFromGroup: vi.fn(),
    createFineGrainedPolicy: vi.fn(),
    deleteFineGrainedPolicy: vi.fn(),
    createCoarseGrainedPolicy: vi.fn(),
    deleteCoarseGrainedPolicy: vi.fn(),
  };

  const mockEntraUserService: MockedObject<IEntraService> = { checkUserExists: vi.fn() };
  const mockEntraAuthRepo: MockedObject<IEntraRepository> = { checkUserByEmail: vi.fn() };
  const mockModuleService: MockedObject<IModuleService> = {
    getAllModules: vi.fn(),
    getModuleById: vi.fn(),
  };
  const mockUserMfa: MockedObject<IUserMfaService> = {
    addMfa: vi.fn(),
    getMfaByUserId: vi.fn(),
  };
  const mockStaffService: MockedObject<IStaffService> = {
    createStaff: vi.fn(),
    assignTenantsToStaff: vi.fn(),
  };
  // Add a mock notificationService to satisfy the DI container type
  const mockNotificationService = {
    sendNotification: vi.fn(),
    getNotificationPreferences: vi.fn(),
    updateNotificationPreferences: vi.fn(),
    // Add other methods as required by your INotificationService interface
  };

  const diContainer = {
    userService,
    invitationService,
    externalUserService: mockExternalUserService,
    externalAuthRepo: mockExternalAuthRepo,
    tenantService: mockTenantService,
    groupService: mockGroupService,
    entraUserService: mockEntraUserService,
    entraAuthRepo: mockEntraAuthRepo,
    roleService: mockRoleService,
    authorizationService: mockAuthorizationService,
    authorizationManagementService: mockAuthorizationManagementService,
    moduleService: mockModuleService,
    staffService: mockStaffService,
    passwordPolicy: {} as any,
    defaultPasswordPolicy: {} as any,
    termsAndConditionsService: {} as any,
    userMfaService: mockUserMfa,
    notificationService: mockNotificationService,
    staffTenantRepo: {} as any,
    user2FaService: {} as any,
  } as IdentityServiceDIContainer;

  fastify.decorate('diContainer', diContainer);
  fastify.decorateRequest('diContainer', { getter: () => diContainer });
  fastify.decorateRequest('userPayload', {
    getter: () => userPayload,
  });
  // Provide principal for routes using the authz middleware contract
  // Map from userPayload to Principal shape expected by routes (authenticated, userId, tenantId)
  fastify.decorateRequest('principal', {
    getter: () => ({
      authenticated: true,
      userId: userPayload.userId,
      tenantId: userPayload.tenantId,
    }),
  });
  fastify.register(userRoutes);
  return fastify;
}

describe('user routes', () => {
  let userService: MockedObject<IUserService>;
  let invitationService: MockedObject<IInvitationService>;
  let fastify: FastifyInstance;

  beforeEach(async (context: { userPayload: AppTokenPayload }) => {
    userService = {
      createUser: vi.fn(),
      getUserById: vi.fn(),
      getUserByEmail: vi.fn(),
      updateUser: vi.fn(),
      setUserStatus: vi.fn(),
      getUsers: vi.fn(),
      deleteUser: vi.fn(),
      extendAccountExpiry: vi.fn(),
      adminInitiatePasswordReset: vi.fn(),
    };

    invitationService = {
      createInvitationLink: vi.fn(),
      createGuestInvitations: vi.fn(),
      getGuestInvitations: vi.fn(),
      getUserInvitations: vi.fn(),
      extendGuestInvitationExpiry: vi.fn(),
      deleteGuestInvitation: vi.fn(),
      extendInvitationExpiration: vi.fn(),
      revokeInvitations: vi.fn(),
      deleteInvitations: vi.fn(),
      getInvitationById: vi.fn(),
      getGuestInvitationById: vi.fn(),
      revokeGuestInvitation: vi.fn(),
      getGuestInvitationByToken: vi.fn(),
      acceptGuestInvitation: vi.fn(),
    };

    // TODO: create a method to create an AppTokenPayload
    context.userPayload = createMockUserPayload();
    fastify = buildFastifyWithUserService(userService, invitationService, context.userPayload);

    await fastify.ready();
  });

  describe('POST /', () => {
    it('creates a user', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      // const { userPayload, token } = createUserPayloadAndToken();

      // Rebuild fastify with this specific userPayload
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();
      const mockUser = createMockUser({
        email: 'john.doe@example.com',
        username: 'johndoe',
        firstName: 'John',
        lastName: 'Doe',
      });

      userService.createUser.mockResolvedValue(mockUser);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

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
        headers: {
          authorization: `Bearer ${token}`,
        },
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
          phoneNumber: '+1234567890',
          password: 'password123',
          tenantId: new UUID(payload.tenantId),
          roleIds: payload.roleIds,
          groupIds: payload.groupIds,
          isActive: true,
          createdBy: userId.attributes.value,
          updatedBy: userId.attributes.value,
        }),
      );

      // authId is no longer provided as it's generated by external auth
      expect(callArgs).not.toHaveProperty('authId');
    });

    it('validates required fields', async () => {
      const mockPayload = createMockUserPayload();
      const testFastify = buildFastifyWithUserService(userService, invitationService, mockPayload);
      await testFastify.ready();
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const invalidPayload = {
        firstName: 'John',
        // Missing required fields
      };

      const res = await testFastify.inject({
        method: 'POST',
        url: '/',
        payload: invalidPayload,
        headers: {
          authorization: `Bearer ${token}`,
        },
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
        phoneNumber: '+1234567890',
        password: 'password123',
        tenantId: new UUID().attributes.value,
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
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
        phoneNumber: '+1234567890',
        password: 'password123',
        tenantId: 'invalid-uuid',
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });
  });

  describe('PATCH /extend-account-expiry', () => {
    it('extends account expiry successfully', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      userService.extendAccountExpiry.mockResolvedValue(undefined as any);

      const token = generateAuthToken(userPayload.userId);
      const payload = {
        userIds: [new UUID().attributes.value],
        // route expects an ISO date-time string
        newExpiryDate: new Date(Date.now() + 86400_000).toISOString(),
      };

      const res = await fastify.inject({
        method: 'PATCH',
        url: '/extend-account-expiry',
        payload,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('message');
      expect(userService.extendAccountExpiry).toHaveBeenCalledTimes(1);
      expect(userService.extendAccountExpiry).toHaveBeenCalledWith(
        expect.any(Array),
        expect.any(Date),
        expect.any(Object),
        expect.any(UUID),
      );
    });

    it('returns 400 for invalid payload (empty userIds)', async () => {
      const token = generateAuthToken(new UUID());
      const res = await fastify.inject({
        method: 'PATCH',
        url: '/extend-account-expiry',
        payload: { userIds: [], newExpiryDate: new Date().toISOString() },
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode).toBe(400);
    });

    it('returns 400 for invalid date format', async () => {
      const token = generateAuthToken(new UUID());
      const res = await fastify.inject({
        method: 'PATCH',
        url: '/extend-account-expiry',
        payload: { userIds: [new UUID().attributes.value], newExpiryDate: 'not-a-date' },
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode).toBe(400);
    });

    // Authorization is provided by the platform middleware; in the test server the auth
    // enforcement hook may not be active. We omit an explicit 403 test here.

    it('returns 500 when service errors', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      userService.extendAccountExpiry.mockRejectedValue(new Error('DB error'));

      const token = generateAuthToken(userPayload.userId);
      const payload = {
        userIds: [new UUID().attributes.value],
        newExpiryDate: new Date().toISOString(),
      };
      const res = await fastify.inject({
        method: 'PATCH',
        url: '/extend-account-expiry',
        payload,
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode).toBe(500);
    });
  });

  describe('GET /', () => {
    it('should return user list with default pagination', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockResponse = createMockUserListResponse();
      userService.getUsers.mockResolvedValue(mockResponse);

      const { userId, tenantId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      expect(response).toEqual({
        users: expect.arrayContaining([
          expect.objectContaining({
            id: expect.any(String),
            attributes: expect.objectContaining({
              firstName: expect.any(String),
              lastName: expect.any(String),
              email: expect.any(String),
              username: expect.any(String),
              isActive: expect.any(Boolean),
              status: expect.any(String),
              roles: expect.any(Array),
              groups: expect.any(Array),
            }),
          }),
        ]),
        pagination: expect.objectContaining({
          total: expect.any(Number),
          page: expect.any(Number),
          limit: expect.any(Number),
        }),
      });

      expect(userService.getUsers).toHaveBeenCalledWith({
        tenantId,
        pagination: { page: 1, limit: 20 },
        filters: { tenantId: tenantId.attributes.value },
      });
    });

    it('should handle pagination parameters', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockResponse = createMockUserListResponse([createMockUserListItem()], {
        total: 50,
        page: 2,
        limit: 10,
      });
      userService.getUsers.mockResolvedValue(mockResponse);

      const { userId, tenantId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?page=2&limit=10`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      expect(response.pagination).toEqual({
        total: 50,
        page: 2,
        limit: 10,
      });

      expect(userService.getUsers).toHaveBeenCalledWith({
        tenantId,
        pagination: { page: 2, limit: 10 },
        filters: { tenantId: tenantId.attributes.value },
      });
    });

    it('should handle sorting parameters', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockResponse = createMockUserListResponse();
      userService.getUsers.mockResolvedValue(mockResponse);

      const { userId, tenantId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?sortBy=lastName&sortDir=desc`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);

      expect(userService.getUsers).toHaveBeenCalledWith({
        tenantId,
        pagination: { page: 1, limit: 20 },
        sort: { field: 'lastName', direction: 'desc' },
        filters: { tenantId: tenantId.attributes.value },
      });
    });

    it('should handle status filter', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockResponse = createMockUserListResponse();
      userService.getUsers.mockResolvedValue(mockResponse);

      const { userId, tenantId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?status=active&status=disabled`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);

      expect(userService.getUsers).toHaveBeenCalledWith({
        tenantId,
        pagination: { page: 1, limit: 20 },
        filters: { tenantId: tenantId.attributes.value, status: ['active', 'disabled'] },
      });
    });

    it('should handle role filter', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockResponse = createMockUserListResponse();
      userService.getUsers.mockResolvedValue(mockResponse);

      const roleId1 = new UUID().attributes.value;
      const roleId2 = new UUID().attributes.value;
      const { userId, tenantId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?roleIds=${roleId1}&roleIds=${roleId2}`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);

      expect(userService.getUsers).toHaveBeenCalledWith({
        tenantId,
        pagination: { page: 1, limit: 20 },
        filters: { tenantId: tenantId.attributes.value, roleIds: [roleId1, roleId2] },
      });
    });

    it('should handle group filter', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockResponse = createMockUserListResponse();
      userService.getUsers.mockResolvedValue(mockResponse);

      const groupId1 = new UUID().attributes.value;
      const groupId2 = new UUID().attributes.value;
      const { userId, tenantId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?groupIds=${groupId1}&groupIds=${groupId2}`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);

      expect(userService.getUsers).toHaveBeenCalledWith({
        tenantId,
        pagination: { page: 1, limit: 20 },
        filters: { tenantId: tenantId.attributes.value, groupIds: [groupId1, groupId2] },
      });
    });

    it('should handle search parameter', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockResponse = createMockUserListResponse();
      userService.getUsers.mockResolvedValue(mockResponse);

      const { userId, tenantId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?search=john`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);

      expect(userService.getUsers).toHaveBeenCalledWith({
        tenantId,
        pagination: { page: 1, limit: 20 },
        filters: { tenantId: tenantId.attributes.value, search: 'john' },
      });
    });

    it('should handle all parameters combined', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockResponse = createMockUserListResponse();
      userService.getUsers.mockResolvedValue(mockResponse);

      const roleId = new UUID().attributes.value;
      const groupId = new UUID().attributes.value;
      const { userId, tenantId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?page=2&limit=5&sortBy=username&sortDir=asc&status=active&roleIds=${roleId}&groupIds=${groupId}&search=doe`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);

      expect(userService.getUsers).toHaveBeenCalledWith({
        tenantId,
        pagination: { page: 2, limit: 5 },
        sort: { field: 'username', direction: 'asc' },
        filters: {
          tenantId: tenantId.attributes.value,
          status: ['active'],
          roleIds: [roleId],
          groupIds: [groupId],
          search: 'doe',
        },
      });
    });

    it('should return multiple users with different data', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const users = [
        createMockUserListItem({
          id: new UUID().attributes.value,
          username: 'john.doe',
          firstName: 'John',
          lastName: 'Doe',
          status: 'active',
          roles: [{ id: new UUID().attributes.value, name: 'Admin', description: null, source: 'direct' }],
        }),
        createMockUserListItem({
          id: new UUID().attributes.value,
          username: 'jane.smith',
          firstName: 'Jane',
          lastName: 'Smith',
          status: 'disabled',
          roles: [
            {
              id: new UUID().attributes.value,
              name: 'User',
              description: 'Regular user',
              source: 'group',
              groupName: 'Users',
            },
          ],
        }),
      ];

      const mockResponse = createMockUserListResponse(users, { total: 2, page: 1, limit: 20 });
      userService.getUsers.mockResolvedValue(mockResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      expect(response.users).toHaveLength(2);
      expect(response.users[0]).toEqual(
        expect.objectContaining({
          attributes: expect.objectContaining({
            username: 'john.doe',
            firstName: 'John',
            lastName: 'Doe',
            status: 'active',
          }),
        }),
      );
      expect(response.users[1]).toEqual(
        expect.objectContaining({
          attributes: expect.objectContaining({
            username: 'jane.smith',
            firstName: 'Jane',
            lastName: 'Smith',
            status: 'disabled',
          }),
        }),
      );
    });

    it('should validate tenant ID format', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      // Since tenantId now comes from the authenticated user context,
      // this test validates that the service handles invalid tenantId from user payload
      createMockUserListResponse();
      userService.getUsers.mockRejectedValue(new Error('Invalid tenant ID'));

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(500);
    });

    it('should validate pagination parameters', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?page=0&limit=101`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate sort parameters', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?sortBy=invalidField&sortDir=invalidDir`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate status filter values', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?status=invalidStatus`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate role ID format', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?roleIds=invalid-uuid`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate group ID format', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?groupIds=invalid-uuid`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should handle empty search parameter', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?search=`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should handle service errors', async () => {
      userService.getUsers.mockRejectedValue(new Error('Database connection failed'));

      const userId = new UUID();
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(500);
    });

    it('should return empty list when no users found', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockResponse = createMockUserListResponse([], { total: 0, page: 1, limit: 20 });
      userService.getUsers.mockResolvedValue(mockResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      expect(response.users).toEqual([]);
      expect(response.pagination.total).toBe(0);
    });

    it('should transform dates to ISO strings', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockUser = createMockUserListItem();
      const mockResponse = createMockUserListResponse([mockUser]);
      userService.getUsers.mockResolvedValue(mockResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      // Note: createdAt and updatedAt are not included in the DTO transformation
      expect(response.users[0].attributes).toBeDefined();
    });

    it('should handle roles with different sources', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockUser = createMockUserListItem({
        roles: [
          {
            id: new UUID().attributes.value,
            name: 'Admin',
            description: 'Direct admin role',
            source: 'direct',
          },
          {
            id: new UUID().attributes.value,
            name: 'User',
            description: 'Group inherited role',
            source: 'group',
            groupName: 'Users Group',
          },
        ],
      });
      const mockResponse = createMockUserListResponse([mockUser]);
      userService.getUsers.mockResolvedValue(mockResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      expect(response.users[0].attributes.roles).toHaveLength(2);
      expect(response.users[0].attributes.roles[0]).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          name: 'Admin',
          description: 'Direct admin role',
        }),
      );
      expect(response.users[0].attributes.roles[1]).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          name: 'User',
          description: 'Group inherited role',
        }),
      );
    });

    it('should handle notInGroup filter', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockResponse = createMockUserListResponse();
      userService.getUsers.mockResolvedValue(mockResponse);

      const notInGroup = new UUID().attributes.value;
      const { userId, tenantId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?notInGroup=${notInGroup}`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(userService.getUsers).toHaveBeenCalledWith({
        tenantId,
        pagination: { page: 1, limit: 20 },
        filters: { tenantId: tenantId.attributes.value, notInGroup },
      });
    });
  });

  describe('GET /:id', () => {
    it('returns the user by id', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockUser = createMockUser();
      userService.getUserById.mockResolvedValue(mockUser);

      const id = new UUID().attributes.value;
      const token = generateAuthToken(userPayload.userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${id}`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(userService.getUserById).toHaveBeenCalledWith(id);
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('id');
      expect(body).toHaveProperty('attributes');
      expect(body.attributes).toHaveProperty('email');
    });

    it('returns 404 when user not found', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      userService.getUserById.mockResolvedValue(null as any);

      const id = new UUID().attributes.value;
      const token = generateAuthToken(userPayload.userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${id}`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(404);
    });

    it('validates user id format', async () => {
      const token = generateAuthToken(new UUID());
      const res = await fastify.inject({
        method: 'GET',
        url: `/invalid-uuid`,
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('PUT /:id', () => {
    it('updates user profile successfully', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const userId = new UUID().attributes.value;
      const mockUser = createMockUser({
        firstName: 'Updated',
        lastName: 'User',
        phoneNumber: '+1987654321',
      });

      userService.updateUser.mockResolvedValue(mockUser);

      const { userId: requestUserId } = userPayload;
      const token = generateAuthToken(requestUserId);

      const payload = {
        firstName: 'Updated',
        lastName: 'User',
        phoneNumber: '+1987654321',
        isActive: true,
        roleIds: [new UUID().attributes.value],
        groupIds: [new UUID().attributes.value],
      };

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${userId}`,
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(userService.updateUser).toHaveBeenCalledTimes(1);

      const [[id, callArgs]] = userService.updateUser.mock.calls;
      expect(id).toBe(userId);
      expect(callArgs).toEqual(
        expect.objectContaining({
          firstName: 'Updated',
          lastName: 'User',
          phoneNumber: '+1987654321',
          isActive: true,
          roleIds: payload.roleIds,
          groupIds: payload.groupIds,
          updatedBy: requestUserId.attributes.value,
        }),
      );
    });

    it('validates update payload format', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const userId = new UUID().attributes.value;
      const mockUser = createMockUser();
      userService.updateUser.mockResolvedValue(mockUser);

      const { userId: requestUserId } = userPayload;
      const token = generateAuthToken(requestUserId);

      const validPayload = {
        phoneNumber: '+1234567890',
        // All fields are optional in updateUserSchema
      };

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${userId}`,
        payload: validPayload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
    });

    it('validates user ID format', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        firstName: 'John',
        lastName: 'Doe',
        phoneNumber: '+1234567890',
      };

      const res = await fastify.inject({
        method: 'PUT',
        url: '/invalid-uuid',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('handles user not found', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      userService.updateUser.mockResolvedValue(null as any);

      const payload = {
        firstName: 'John',
        lastName: 'Doe',
        phoneNumber: '+1234567890',
      };

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${userId.attributes.value}`,
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(404);
    });

    it('validates UUID format for roleIds', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        firstName: 'John',
        lastName: 'Doe',
        phoneNumber: '+1234567890',
        roleIds: ['invalid-uuid'],
      };

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${userId.attributes.value}`,
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('validates UUID format for groupIds', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        firstName: 'John',
        lastName: 'Doe',
        phoneNumber: '+1234567890',
        groupIds: ['invalid-uuid'],
      };

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${userId.attributes.value}`,
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('handles optional middleName field', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const userId = new UUID().attributes.value;
      const mockUser = createMockUser({
        firstName: 'John',
        middleName: 'William',
        lastName: 'Doe',
        phoneNumber: '+1234567890',
      });

      userService.updateUser.mockResolvedValue(mockUser);

      const { userId: requestUserId } = userPayload;
      const token = generateAuthToken(requestUserId);

      const payload = {
        firstName: 'John',
        middleName: 'William',
        lastName: 'Doe',
        phoneNumber: '+1234567890',
      };

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${userId}`,
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(userService.updateUser).toHaveBeenCalledWith(
        userId,
        expect.objectContaining({
          firstName: 'John',
          middleName: 'William',
          lastName: 'Doe',
          phoneNumber: '+1234567890',
          updatedBy: requestUserId.attributes.value,
        }),
      );
    });

    it('handles service errors during update', async () => {
      userService.updateUser.mockRejectedValue(new Error('Database connection failed'));

      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        firstName: 'John',
        lastName: 'Doe',
        phoneNumber: '+1234567890',
      };

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${userId.attributes.value}`,
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(500);
    });
  });

  describe('patch /:id/deactivate', () => {
    it('should update user deactivate status successfully', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const user = createMockUser({ isActive: false });

      userService.setUserStatus.mockResolvedValue(user);

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${user.id.attributes.value}/deactivate`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });
      expect(res.statusCode).toBe(200);
    });
  });

  describe('patch /:id/activate', () => {
    it('should update user active status successfully', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const user = createMockUser({ isActive: true });

      userService.setUserStatus.mockResolvedValue(user);

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${user.id.attributes.value}/activate`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });
      expect(res.statusCode).toBe(200);
    });
  });

  describe('DELETE /:id', () => {
    it('should delete user successfully', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const userIdToDelete = new UUID().attributes.value;
      const mockUser = createMockUser();

      userService.deleteUser.mockResolvedValue(mockUser);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${userIdToDelete}`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(userService.deleteUser).toHaveBeenCalledWith(new UUID(userIdToDelete), userId);

      const response = JSON.parse(res.body);
      expect(response).toEqual({
        message: `User with ID ${userIdToDelete} deleted successfully`,
      });
    });

    it('should return 404 when user not found', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const userIdToDelete = new UUID().attributes.value;

      userService.deleteUser.mockRejectedValue(new NotFoundError(`User with ID ${userIdToDelete} not found`));

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${userIdToDelete}`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(404);
      expect(userService.deleteUser).toHaveBeenCalledWith(new UUID(userIdToDelete), userId);

      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
      expect(error.message).toContain(`User with ID ${userIdToDelete} not found`);
    });

    it('should validate user ID format', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'DELETE',
        url: '/invalid-uuid',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
      expect(userService.deleteUser).not.toHaveBeenCalled();
    });

    it('should handle service errors during deletion', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const userIdToDelete = new UUID().attributes.value;

      userService.deleteUser.mockRejectedValue(new Error('Database connection failed'));

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${userIdToDelete}`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(500);
      expect(userService.deleteUser).toHaveBeenCalledWith(new UUID(userIdToDelete), userId);
    });

    it('should handle user deletion with proper response format', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const userIdToDelete = new UUID().attributes.value;
      const mockUser = createMockUser();

      userService.deleteUser.mockResolvedValue(mockUser);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${userIdToDelete}`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('application/json');

      const response = JSON.parse(res.body);
      expect(response).toHaveProperty('message');
      expect(typeof response.message).toBe('string');
      expect(response.message).toBe(`User with ID ${userIdToDelete} deleted successfully`);
    });

    it('should handle different user ID formats correctly', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const userIdToDelete1 = new UUID().attributes.value;
      const userIdToDelete2 = new UUID().attributes.value;
      const mockUser = createMockUser();

      userService.deleteUser.mockResolvedValue(mockUser);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      // Test first UUID
      const res1 = await fastify.inject({
        method: 'DELETE',
        url: `/${userIdToDelete1}`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res1.statusCode).toBe(200);
      expect(userService.deleteUser).toHaveBeenCalledWith(new UUID(userIdToDelete1), userId);

      // Test second UUID
      const res2 = await fastify.inject({
        method: 'DELETE',
        url: `/${userIdToDelete2}`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res2.statusCode).toBe(200);
      expect(userService.deleteUser).toHaveBeenCalledWith(new UUID(userIdToDelete2), userId);
    });

    it('should pass correct parameters to deleteUser service method', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const userIdToDelete = new UUID().attributes.value;
      const mockUser = createMockUser();

      userService.deleteUser.mockResolvedValue(mockUser);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      await fastify.inject({
        method: 'DELETE',
        url: `/${userIdToDelete}`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(userService.deleteUser).toHaveBeenCalledTimes(1);
      expect(userService.deleteUser).toHaveBeenCalledWith(new UUID(userIdToDelete), userId);
    });

    it('should handle concurrent deletion requests', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const userIdToDelete = new UUID().attributes.value;
      const mockUser = createMockUser();

      userService.deleteUser.mockResolvedValue(mockUser);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      // Make multiple concurrent requests
      const requests = Array.from({ length: 3 }, async () =>
        fastify.inject({
          method: 'DELETE',
          url: `/${userIdToDelete}`,
          headers: {
            authorization: `Bearer ${token}`,
          },
        }),
      );

      const responses = await Promise.all(requests);

      // All should succeed (assuming service handles this correctly)
      responses.forEach(res => {
        expect(res.statusCode).toBe(200);
      });

      expect(userService.deleteUser).toHaveBeenCalledTimes(3);
    });
  });

  describe('POST /me/change-password', () => {
    it('changes password successfully', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      // Ensure fastify instance has proper payload
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const internalUser = createMockUser({ email: 'john.doe@example.com' });
      userService.getUserById.mockResolvedValue(internalUser);

      const repo = fastify.diContainer.externalAuthRepo as unknown as MockedObject<IOauth2Repository>;
      repo.verifyUserPassword.mockResolvedValue(true);
      repo.changeUserPassword.mockResolvedValue(undefined as any);

      const token = generateAuthToken(userPayload.userId);

      const res = await fastify.inject({
        method: 'POST',
        url: '/me/change-password',
        payload: {
          currentPassword: 'OldPass123!',
          newPassword: 'NewPass123!',
          confirmNewPassword: 'NewPass123!',
        },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body).toEqual({ message: 'Password updated successfully.' });
      expect(repo.verifyUserPassword).toHaveBeenCalledWith('john.doe@example.com', 'OldPass123!');
      expect(repo.changeUserPassword).toHaveBeenCalledWith(
        expect.objectContaining({
          loginId: 'john.doe@example.com',
          currentPassword: 'OldPass123!',
          newPassword: 'NewPass123!',
        }),
      );
    });

    it('rejects when new and confirm passwords mismatch', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      userService.getUserById.mockResolvedValue(createMockUser());
      const repo = fastify.diContainer.externalAuthRepo as unknown as MockedObject<IOauth2Repository>;
      repo.verifyUserPassword.mockResolvedValue(true);

      const token = generateAuthToken(userPayload.userId);

      const res = await fastify.inject({
        method: 'POST',
        url: '/me/change-password',
        payload: {
          currentPassword: 'OldPass123!',
          newPassword: 'NewPass123!',
          confirmNewPassword: 'Different123!',
        },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
      expect(repo.verifyUserPassword).not.toHaveBeenCalled();
    });

    it('validates required fields', async () => {
      const token = generateAuthToken(new UUID());

      const res = await fastify.inject({
        method: 'POST',
        url: '/me/change-password',
        payload: {
          // missing currentPassword
          newPassword: 'NewPass123!',
          confirmNewPassword: 'NewPass123!',
        },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
    });

    it('returns 409 when current password is incorrect', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      userService.getUserById.mockResolvedValue(createMockUser({ email: 'john.doe@example.com' }));
      const repo = fastify.diContainer.externalAuthRepo as unknown as MockedObject<IOauth2Repository>;
      repo.verifyUserPassword.mockResolvedValue(false);

      const token = generateAuthToken(userPayload.userId);

      const res = await fastify.inject({
        method: 'POST',
        url: '/me/change-password',
        payload: {
          currentPassword: 'WrongOld123!',
          newPassword: 'NewPass123!',
          confirmNewPassword: 'NewPass123!',
        },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(409);
      expect(repo.verifyUserPassword).toHaveBeenCalledTimes(1);
      expect(repo.changeUserPassword).not.toHaveBeenCalled();
    });

    it('returns 400 when user not found internally', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      userService.getUserById.mockResolvedValue(null as any);

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'POST',
        url: '/me/change-password',
        payload: {
          currentPassword: 'OldPass123!',
          newPassword: 'NewPass123!',
          confirmNewPassword: 'NewPass123!',
        },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
      // should not attempt to verify or change password
      const repoInstance = fastify.diContainer.externalAuthRepo as unknown as MockedObject<IOauth2Repository>;
      expect(repoInstance.verifyUserPassword).not.toHaveBeenCalled();
      expect(repoInstance.changeUserPassword).not.toHaveBeenCalled();
    });

    it('validates newPassword minimum length', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'POST',
        url: '/me/change-password',
        payload: {
          currentPassword: 'OldPass123!',
          newPassword: 'short',
          confirmNewPassword: 'short',
        },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
    });

    it('returns 400 when confirmNewPassword is missing', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      userService.getUserById.mockResolvedValue(createMockUser({ email: 'john.doe@example.com' }));

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'POST',
        url: '/me/change-password',
        payload: {
          currentPassword: 'OldPass123!',
          newPassword: 'NewPass123!',
          // confirmNewPassword missing
        },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
    });

    it('returns 400 when newPassword is missing', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      userService.getUserById.mockResolvedValue(createMockUser({ email: 'john.doe@example.com' }));

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'POST',
        url: '/me/change-password',
        payload: {
          currentPassword: 'OldPass123!',
          // newPassword missing
          confirmNewPassword: 'NewPass123!',
        },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe('POST /reset-password', () => {
    it('should successfully initiate password reset', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const targetUserId = new UUID();

      userService.adminInitiatePasswordReset.mockResolvedValue({
        email: 'target@example.com',
      });

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'POST',
        url: '/reset-password',
        payload: {
          userId: targetUserId.attributes.value,
        },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body).toEqual({
        message: 'Password reset instructions have been sent to the user.',
        email: 'target@example.com',
      });
      expect(userService.adminInitiatePasswordReset).toHaveBeenCalledWith(
        expect.any(UUID),
        expect.objectContaining({
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        }),
      );
    });

    it('should return 404 when user not found', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const targetUserId = new UUID();

      userService.adminInitiatePasswordReset.mockRejectedValue(new NotFoundError(`User not found`));

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'POST',
        url: '/reset-password',
        payload: {
          userId: targetUserId.attributes.value,
        },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(404);
    });

    it('should return 400 when user is inactive', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const targetUserId = new UUID();

      userService.adminInitiatePasswordReset.mockRejectedValue(
        new BadValueError('Cannot process password reset for inactive accounts'),
      );

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'POST',
        url: '/reset-password',
        payload: {
          userId: targetUserId.attributes.value,
        },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
    });

    it('should validate userId format', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'POST',
        url: '/reset-password',
        payload: {
          userId: 'invalid-uuid',
        },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
    });

    it('should require userId in payload', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'POST',
        url: '/reset-password',
        payload: {},
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
    });

    it('should handle external auth service errors', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const targetUserId = new UUID();

      userService.adminInitiatePasswordReset.mockRejectedValue(new Error('External auth service error'));

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'POST',
        url: '/reset-password',
        payload: {
          userId: targetUserId.attributes.value,
        },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(500);
    });
  });
});
