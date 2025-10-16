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
import { NotFoundError, BadValueError } from '@intterra/errors';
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
    sendForgotPasswordLink: vi.fn(),
  };
  const mockExternalAuthRepo: IOauth2Repository = {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn(),
    updateAuthExternalUserEmail: vi.fn(),
    deleteAuthExternalUser: vi.fn(),
    createAuthExternalStaff: vi.fn(),
    verifyUserPassword: vi.fn(),
    changeUserPassword: vi.fn(),
    sendForgotPasswordUrl: vi.fn(),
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
  const mockRoleService: MockedObject<IRoleService> = {
    getRolesByTenantId: vi.fn(),
    getRoleById: vi.fn(),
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
    termsAndConditionsService: {} as any,
    userMfaService: mockUserMfa,
    notificationService: mockNotificationService,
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
    };

    invitationService = {
      createInvitationLink: vi.fn(),
      createGuestInvitations: vi.fn(),
      getGuestInvitations: vi.fn(),
      getUserInvitations: vi.fn(),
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

  describe('GET /invitations/guests/:token', () => {
    it('should return guest invitation details when found', async () => {
      const token = 'guest-token-123';
      const mockDetails = {
        token,
        email: 'guest@example.com',
        agency: 'Acme Fire',
      };

      invitationService.getGuestInvitationByToken.mockResolvedValueOnce(mockDetails);

      const res = await fastify.inject({
        method: 'GET',
        url: `/invitations/guests/token/${token}`,
      });

      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toEqual(mockDetails);
      expect(invitationService.getGuestInvitationByToken).toHaveBeenCalledWith(token);
    });

    it('should return 404 when guest invitation token is not found', async () => {
      const token = 'missing-token-xyz';
      invitationService.getGuestInvitationByToken.mockResolvedValueOnce(null);

      const res = await fastify.inject({
        method: 'GET',
        url: `/invitations/guests/token/${token}`,
      });

      expect(res.statusCode).toBe(404);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty(
        'message',
        'The invitation link you clicked is not valid or has been corrupted.',
      );
    });
  });

  describe('POST /invitations/guests/:token/signup', () => {
    const validPayload = {
      firstName: 'Jane',
      lastName: 'Doe',
      password: 'password123',
      confirmPassword: 'password123',
      email: 'guest@example.com',
      username: 'guestuser',
      phoneNumber: '+1234567890',
      title: 'Guest',
    };

    it('should create a guest user when token and payload are valid', async () => {
      const token = 'guest-token-accept-1';
      invitationService.acceptGuestInvitation.mockResolvedValueOnce();

      const res = await fastify.inject({
        method: 'POST',
        url: `/invitations/guests/token/${token}/signup`,
        payload: validPayload,
      });

      expect(res.statusCode).toBe(201);
      const body = JSON.parse(res.body);
      expect(body).toEqual({ message: 'Guest user account created successfully' });
      expect(invitationService.acceptGuestInvitation).toHaveBeenCalledWith(token, validPayload);
    });

    it('should return 400 when validation fails (e.g., short password)', async () => {
      const token = 'guest-token-accept-2';
      const invalid = { ...validPayload, password: 'short', confirmPassword: 'short' };

      const res = await fastify.inject({
        method: 'POST',
        url: `/invitations/guests/token/${token}/signup`,
        payload: invalid,
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should return 400 when passwords do not match', async () => {
      const token = 'guest-token-accept-3';
      const mismatch = { ...validPayload, confirmPassword: 'differentPass' };

      const res = await fastify.inject({
        method: 'POST',
        url: `/invitations/guests/token/${token}/signup`,
        payload: mismatch,
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message', 'Password mismatch');
    });

    it('should return 404 when token is invalid or not found', async () => {
      const token = 'guest-token-accept-missing';
      invitationService.acceptGuestInvitation.mockRejectedValueOnce(
        new NotFoundError('Guest invitation not found'),
      );

      const res = await fastify.inject({
        method: 'POST',
        url: `/invitations/guests/token/${token}/signup`,
        payload: validPayload,
      });

      expect(res.statusCode).toBe(404);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message', 'Guest invitation not found');
    });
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
          tenantId: payload.tenantId,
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

  describe('GET /', () => {
    it('should return user list with default pagination', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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

    it('should handle pagination parameters', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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

    it('should handle sorting parameters', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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

    it('should handle search parameter', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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

    it('should handle all parameters combined', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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
          roles: [
            { id: new UUID().attributes.value, name: 'Admin', description: null, source: 'direct' },
          ],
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

    it('should validate tenant ID format', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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

    it('should return empty list when no users found', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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

    it('should transform dates to ISO strings', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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

    it('should handle roles with different sources', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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

    it('should handle notInGroup filter', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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

    it('returns 404 when user not found', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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
    it('updates user profile successfully', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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

    it('validates update payload format', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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

    it('handles optional middleName field', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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
    it('should delete user successfully', async ({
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
      expect(userService.deleteUser).toHaveBeenCalledWith(new UUID(userIdToDelete), userId);

      const response = JSON.parse(res.body);
      expect(response).toEqual({
        message: `User with ID ${userIdToDelete} deleted successfully`,
      });
    });

    it('should return 404 when user not found', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const userIdToDelete = new UUID().attributes.value;

      userService.deleteUser.mockRejectedValue(
        new NotFoundError(`User with ID ${userIdToDelete} not found`),
      );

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

    it('should validate user ID format', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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

    it('should handle service errors during deletion', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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

    it('should handle concurrent deletion requests', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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

  describe('POST /invitations', () => {
    it('should create an invitation link successfully', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const roleId1 = new UUID().attributes.value;
      const groupId1 = new UUID().attributes.value;
      const mockInvitationResponse = {
        invitationData: {
          id: new UUID().attributes.value,
          tenantId: userPayload.tenantId.attributes.value,
          purpose: 'Test invitation',
          token: 'test-token-12345',
          targetAudience: 'MY_AGENCY_USERS' as const,
          expiresAt: new Date('2025-12-31T23:59:59.999Z'),
          revokedAt: null,
          revokedBy: null,
          lastUsedAt: null,
          createdAt: new Date('2025-09-04T10:00:00.000Z'),
          updatedAt: new Date('2025-09-04T10:00:00.000Z'),
          createdBy: userPayload.userId.attributes.value,
          updatedBy: userPayload.userId.attributes.value,
          isDeleted: false,
          roleIds: [new UUID(roleId1)],
          groupIds: [new UUID(groupId1)],
        },
        invitationUrl: 'http://localhost:3000/invite/test-token-12345',
      };

      invitationService.createInvitationLink.mockResolvedValue(mockInvitationResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const payload = {
        purpose: 'Test invitation',
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31',
        roleIds: [roleId1],
        groupIds: [groupId1],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(201);
      expect(invitationService.createInvitationLink).toHaveBeenCalledWith(
        expect.objectContaining({
          purpose: 'Test invitation',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: '2025-12-31',
          roleIds: [expect.objectContaining({ attributes: { value: roleId1 } })],
          groupIds: [expect.objectContaining({ attributes: { value: groupId1 } })],
          tenantId: userPayload.tenantId.attributes.value,
          createdBy: userId.attributes.value,
          updatedBy: userId.attributes.value,
        }),
      );

      const response = JSON.parse(res.body);
      expect(response).toEqual({
        id: mockInvitationResponse.invitationData.id,
        createdAt: '2025-09-04T10:00:00.000Z',
        updatedAt: '2025-09-04T10:00:00.000Z',
        createdBy: userPayload.userId.attributes.value,
        updatedBy: userPayload.userId.attributes.value,
        attributes: {
          tenantId: userPayload.tenantId.attributes.value,
          purpose: 'Test invitation',
          token: 'test-token-12345',
          invitationUrl: 'http://localhost:3000/invite/test-token-12345',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: '2025-12-31T23:59:59.999Z',
          revokedAt: null,
          revokedBy: null,
          lastUsedAt: null,
          roleIds: [roleId1],
          groupIds: [groupId1],
        },
      });
    });

    it('should create invitation with roles and groups', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const roleId1 = new UUID().attributes.value;
      const roleId2 = new UUID().attributes.value;
      const groupId1 = new UUID().attributes.value;
      const groupId2 = new UUID().attributes.value;

      const mockInvitationResponse = {
        invitationData: {
          id: new UUID().attributes.value,
          tenantId: userPayload.tenantId.attributes.value,
          purpose: 'Team invitation',
          token: 'team-token-67890',
          targetAudience: 'EXTERNAL_INTERRA_USERS' as const,
          expiresAt: new Date('2025-12-31T23:59:59.999Z'),
          revokedAt: null,
          revokedBy: null,
          lastUsedAt: null,
          createdAt: new Date('2025-09-04T10:00:00.000Z'),
          updatedAt: new Date('2025-09-04T10:00:00.000Z'),
          createdBy: userPayload.userId.attributes.value,
          updatedBy: userPayload.userId.attributes.value,
          isDeleted: false,
          roleIds: [new UUID(roleId1), new UUID(roleId2)],
          groupIds: [new UUID(groupId1), new UUID(groupId2)],
        },
        invitationUrl: 'http://localhost:3000/invite/team-token-67890',
      };

      invitationService.createInvitationLink.mockResolvedValue(mockInvitationResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const payload = {
        purpose: 'Team invitation',
        targetAudience: 'EXTERNAL_INTERRA_USERS',
        expiresAt: '2025-12-31',
        roleIds: [roleId1, roleId2],
        groupIds: [groupId1, groupId2],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(201);
      expect(invitationService.createInvitationLink).toHaveBeenCalledWith(
        expect.objectContaining({
          purpose: 'Team invitation',
          targetAudience: 'EXTERNAL_INTERRA_USERS',
          roleIds: [
            expect.objectContaining({ attributes: { value: roleId1 } }),
            expect.objectContaining({ attributes: { value: roleId2 } }),
          ],
          groupIds: [
            expect.objectContaining({ attributes: { value: groupId1 } }),
            expect.objectContaining({ attributes: { value: groupId2 } }),
          ],
        }),
      );

      const response = JSON.parse(res.body);
      expect(response.attributes.roleIds).toEqual([roleId1, roleId2]);
      expect(response.attributes.groupIds).toEqual([groupId1, groupId2]);
    });

    it('should validate required fields', async () => {
      const mockPayload = createMockUserPayload();
      const testFastify = buildFastifyWithUserService(userService, invitationService, mockPayload);
      await testFastify.ready();
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const invalidPayload = {
        purpose: 'Test invitation',
        // Missing required targetAudience and expiresAt
      };

      const res = await testFastify.inject({
        method: 'POST',
        url: '/invitations',
        payload: invalidPayload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate targetAudience enum values', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        purpose: 'Test invitation',
        targetAudience: 'INVALID_AUDIENCE',
        expiresAt: '2025-12-31T23:59:59.999Z',
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate date-time format for expiresAt', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        purpose: 'Test invitation',
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: 'invalid-date',
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate UUID format for roleIds', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        purpose: 'Test invitation',
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31',
        roleIds: ['invalid-uuid'],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate UUID format for groupIds', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        purpose: 'Test invitation',
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31',
        groupIds: ['invalid-uuid'],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate purpose is required (min length 3)', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        // purpose missing
        targetAudience: 'ANY_AUTHENTICATED_USER',
        expiresAt: '2025-12-31',
        roleIds: [new UUID().attributes.value],
        groupIds: [new UUID().attributes.value],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should handle service errors', async () => {
      invitationService.createInvitationLink.mockRejectedValue(new Error('Service error'));

      const { userId } = createMockUserPayload();
      const token = generateAuthToken(userId);

      const payload = {
        purpose: 'Test invitation',
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31',
        roleIds: [new UUID().attributes.value],
        groupIds: [new UUID().attributes.value],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(500);
      expect(invitationService.createInvitationLink).toHaveBeenCalledTimes(1);
    });

    it('should return proper DTO format matching other APIs', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const invitationId = new UUID().attributes.value;
      const mockInvitationResponse = {
        invitationData: {
          id: invitationId,
          tenantId: userPayload.tenantId.attributes.value,
          purpose: 'Format test',
          token: 'format-test-token',
          targetAudience: 'MY_AGENCY_USERS' as const,
          expiresAt: new Date('2025-12-31T23:59:59.999Z'),
          revokedAt: null,
          revokedBy: null,
          lastUsedAt: null,
          createdAt: new Date('2025-09-04T10:00:00.000Z'),
          updatedAt: new Date('2025-09-04T11:00:00.000Z'),
          createdBy: userPayload.userId.attributes.value,
          updatedBy: userPayload.userId.attributes.value,
          isDeleted: false,
          roleIds: [],
          groupIds: [],
        },
        invitationUrl: 'http://localhost:3000/invite/format-test-token',
      };

      invitationService.createInvitationLink.mockResolvedValue(mockInvitationResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const payload = {
        purpose: 'Format test',
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31',
        roleIds: [new UUID().attributes.value],
        groupIds: [new UUID().attributes.value],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(201);
      const response = JSON.parse(res.body);

      // Verify top-level structure matches other APIs
      expect(response).toHaveProperty('id');
      expect(response).toHaveProperty('createdAt');
      expect(response).toHaveProperty('updatedAt');
      expect(response).toHaveProperty('createdBy');
      expect(response).toHaveProperty('updatedBy');
      expect(response).toHaveProperty('attributes');

      // Verify attributes structure
      expect(response.attributes).toHaveProperty('tenantId');
      expect(response.attributes).toHaveProperty('purpose');
      expect(response.attributes).toHaveProperty('token');
      expect(response.attributes).toHaveProperty('invitationUrl');
      expect(response.attributes).toHaveProperty('targetAudience');
      expect(response.attributes).toHaveProperty('expiresAt');
      expect(response.attributes).toHaveProperty('roleIds');
      expect(response.attributes).toHaveProperty('groupIds');

      // Verify proper ISO date format
      expect(response.createdAt).toBe('2025-09-04T10:00:00.000Z');
      expect(response.updatedAt).toBe('2025-09-04T11:00:00.000Z');
      expect(response.attributes.expiresAt).toBe('2025-12-31T23:59:59.999Z');
    });
  });

  describe('POST /invitations/guests', () => {
    it('should create guest invitations successfully', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const roleId = new UUID().attributes.value;
      const groupId = new UUID().attributes.value;
      const mockGuestInvitationResponse = {
        guestInvitations: [
          {
            id: new UUID(),
            tenantId: userPayload.tenantId,
            email: 'guest1@example.com',
            token: 'guest-token-123',
            linkExpiresAt: new Date('2025-12-31T23:59:59.999Z'),
            accountExpiresAt: new Date('2026-12-31T23:59:59.999Z'),
            purpose: 'Guest access',
            acceptedAt: null,
            acceptedUserId: null,
            revokedAt: null,
            revokedBy: null,
            createdAt: new Date('2025-09-12T10:00:00.000Z'),
            updatedAt: new Date('2025-09-12T10:00:00.000Z'),
            createdBy: userPayload.userId,
            updatedBy: userPayload.userId,
            isDeleted: false,
            roleIds: [new UUID(roleId)],
            groupIds: [new UUID(groupId)],
            roles: [],
            groups: [],
          },
          {
            id: new UUID(),
            tenantId: userPayload.tenantId,
            email: 'guest2@example.com',
            token: 'guest-token-456',
            linkExpiresAt: new Date('2025-12-31T23:59:59.999Z'),
            accountExpiresAt: new Date('2026-12-31T23:59:59.999Z'),
            purpose: 'Guest access',
            acceptedAt: null,
            acceptedUserId: null,
            revokedAt: null,
            revokedBy: null,
            createdAt: new Date('2025-09-12T10:00:00.000Z'),
            updatedAt: new Date('2025-09-12T10:00:00.000Z'),
            createdBy: userPayload.userId,
            updatedBy: userPayload.userId,
            isDeleted: false,
            roleIds: [new UUID(roleId)],
            groupIds: [new UUID(groupId)],
            roles: [],
            groups: [],
          },
        ],
        invitationUrls: [
          {
            email: 'guest1@example.com',
            url: 'http://localhost:3000/guest-invite/guest-token-123',
          },
          {
            email: 'guest2@example.com',
            url: 'http://localhost:3000/guest-invite/guest-token-456',
          },
        ],
      };

      invitationService.createGuestInvitations.mockResolvedValue(mockGuestInvitationResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const payload = {
        emails: ['guest1@example.com', 'guest2@example.com'],
        linkExpiresAt: '2025-12-31',
        accountExpiresAt: '2026-12-31',
        purpose: 'Guest access',
        roleIds: [roleId],
        groupIds: [groupId],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(201);
      expect(invitationService.createGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          emails: ['guest1@example.com', 'guest2@example.com'],
          linkExpiresAt: '2025-12-31',
          accountExpiresAt: '2026-12-31',
          purpose: 'Guest access',
          roleIds: [expect.objectContaining({ attributes: { value: roleId } })],
          groupIds: [expect.objectContaining({ attributes: { value: groupId } })],
          tenantId: userPayload.tenantId.attributes.value,
          createdBy: userId.attributes.value,
          updatedBy: userId.attributes.value,
        }),
      );

      const response = JSON.parse(res.body);
      expect(response).toEqual({
        guestInvitations: expect.arrayContaining([
          expect.objectContaining({
            id: expect.any(String),
            attributes: expect.objectContaining({
              email: 'guest1@example.com',
              token: 'guest-token-123',
              linkExpiresAt: '2025-12-31T23:59:59.999Z',
              accountExpiresAt: '2026-12-31T23:59:59.999Z',
              purpose: 'Guest access',
            }),
          }),
          expect.objectContaining({
            id: expect.any(String),
            attributes: expect.objectContaining({
              email: 'guest2@example.com',
              token: 'guest-token-456',
              linkExpiresAt: '2025-12-31T23:59:59.999Z',
              accountExpiresAt: '2026-12-31T23:59:59.999Z',
              purpose: 'Guest access',
            }),
          }),
        ]),
        invitationUrls: [
          {
            email: 'guest1@example.com',
            url: 'http://localhost:3000/guest-invite/guest-token-123',
          },
          {
            email: 'guest2@example.com',
            url: 'http://localhost:3000/guest-invite/guest-token-456',
          },
        ],
      });
    });

    it('should create guest invitations with roles and groups', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const roleId1 = new UUID().attributes.value;
      const groupId1 = new UUID().attributes.value;

      const mockGuestInvitationResponse = {
        guestInvitations: [
          {
            id: new UUID(),
            tenantId: userPayload.tenantId,
            email: 'privileged.guest@example.com',
            token: 'privileged-guest-token-789',
            linkExpiresAt: new Date('2025-12-31T23:59:59.999Z'),
            accountExpiresAt: new Date('2026-12-31T23:59:59.999Z'),
            purpose: 'Privileged guest access',
            acceptedAt: null,
            acceptedUserId: null,
            revokedAt: null,
            revokedBy: null,
            createdAt: new Date('2025-09-12T10:00:00.000Z'),
            updatedAt: new Date('2025-09-12T10:00:00.000Z'),
            createdBy: userPayload.userId,
            updatedBy: userPayload.userId,
            isDeleted: false,
            roleIds: [new UUID(roleId1)],
            groupIds: [new UUID(groupId1)],
            roles: [
              { id: new UUID(roleId1), name: 'Test Role', description: 'Test Role Description' },
            ],
            groups: [
              { id: new UUID(groupId1), name: 'Test Group', description: 'Test Group Description' },
            ],
          },
        ],
        invitationUrls: [
          {
            email: 'privileged.guest@example.com',
            url: 'http://localhost:3000/guest-invite/privileged-guest-token-789',
          },
        ],
      };

      invitationService.createGuestInvitations.mockResolvedValue(mockGuestInvitationResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const payload = {
        emails: ['privileged.guest@example.com'],
        linkExpiresAt: '2025-12-31',
        accountExpiresAt: '2026-12-31',
        purpose: 'Privileged guest access',
        roleIds: [roleId1],
        groupIds: [groupId1],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(201);
      expect(invitationService.createGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          emails: ['privileged.guest@example.com'],
          roleIds: [expect.objectContaining({ attributes: { value: roleId1 } })],
          groupIds: [expect.objectContaining({ attributes: { value: groupId1 } })],
        }),
      );

      const response = JSON.parse(res.body);
      expect(response.guestInvitations[0].attributes.roleIds).toEqual([roleId1]);
      expect(response.guestInvitations[0].attributes.groupIds).toEqual([groupId1]);
    });

    it('should validate required fields', async () => {
      const mockPayload = createMockUserPayload();
      const testFastify = buildFastifyWithUserService(userService, invitationService, mockPayload);
      await testFastify.ready();
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const invalidPayload = {
        emails: ['guest@example.com'],
        linkExpiresAt: '2025-12-31',
        // Missing required accountExpiresAt
      };

      const res = await testFastify.inject({
        method: 'POST',
        url: '/invitations/guests',
        payload: invalidPayload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate email format', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        emails: ['invalid-email'],
        linkExpiresAt: '2025-12-31T23:59:59.999Z',
        accountExpiresAt: '2026-12-31T23:59:59.999Z',
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate emails array is not empty', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        emails: [],
        linkExpiresAt: '2025-12-31T23:59:59.999Z',
        accountExpiresAt: '2026-12-31T23:59:59.999Z',
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate date format for linkExpiresAt', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        emails: ['guest@example.com'],
        linkExpiresAt: 'invalid-date',
        accountExpiresAt: '2026-12-31',
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate date format for accountExpiresAt', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        emails: ['guest@example.com'],
        linkExpiresAt: '2025-12-31',
        accountExpiresAt: 'invalid-date',
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate UUID format for roleIds', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        emails: ['guest@example.com'],
        linkExpiresAt: '2025-12-31T23:59:59.999Z',
        accountExpiresAt: '2026-12-31T23:59:59.999Z',
        roleIds: ['invalid-uuid'],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate UUID format for groupIds', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        emails: ['guest@example.com'],
        linkExpiresAt: '2025-12-31T23:59:59.999Z',
        accountExpiresAt: '2026-12-31T23:59:59.999Z',
        groupIds: ['invalid-uuid'],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should validate purpose is required (min length 3)', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const payload = {
        emails: ['guest@example.com'],
        linkExpiresAt: '2025-12-31',
        accountExpiresAt: '2026-12-31',
        // purpose missing
        roleIds: [new UUID().attributes.value],
        groupIds: [new UUID().attributes.value],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('should handle service errors', async () => {
      invitationService.createGuestInvitations.mockRejectedValue(new Error('Service error'));

      const { userId } = createMockUserPayload();
      const token = generateAuthToken(userId);

      const payload = {
        emails: ['guest@example.com'],
        linkExpiresAt: '2025-12-31',
        accountExpiresAt: '2026-12-31',
        purpose: 'Test guest invitation',
        roleIds: [new UUID().attributes.value],
        groupIds: [new UUID().attributes.value],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(500);
      expect(invitationService.createGuestInvitations).toHaveBeenCalledTimes(1);
    });

    it('should handle multiple email addresses', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const emails = [
        'guest1@example.com',
        'guest2@example.com',
        'guest3@example.com',
        'guest4@example.com',
        'guest5@example.com',
      ];

      const mockGuestInvitations = emails.map((email, index) => ({
        id: new UUID(),
        tenantId: userPayload.tenantId,
        email,
        token: `bulk-guest-token-${index + 1}`,
        linkExpiresAt: new Date('2025-12-31T23:59:59.999Z'),
        accountExpiresAt: new Date('2026-12-31T23:59:59.999Z'),
        purpose: 'Bulk guest invitation',
        acceptedAt: null,
        acceptedUserId: null,
        revokedAt: null,
        revokedBy: null,
        createdAt: new Date('2025-09-12T10:00:00.000Z'),
        updatedAt: new Date('2025-09-12T10:00:00.000Z'),
        createdBy: userPayload.userId,
        updatedBy: userPayload.userId,
        isDeleted: false,
        roleIds: [],
        groupIds: [],
        roles: [],
        groups: [],
      }));

      const mockInvitationUrls = emails.map((email, index) => ({
        email,
        url: `http://localhost:3000/guest-invite/bulk-guest-token-${index + 1}`,
      }));

      const mockGuestInvitationResponse = {
        guestInvitations: mockGuestInvitations,
        invitationUrls: mockInvitationUrls,
      };

      invitationService.createGuestInvitations.mockResolvedValue(mockGuestInvitationResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const payload = {
        emails,
        linkExpiresAt: '2025-12-31',
        accountExpiresAt: '2026-12-31',
        purpose: 'Bulk guest invitation',
        roleIds: [new UUID().attributes.value],
        groupIds: [new UUID().attributes.value],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(201);

      const [[callArgs]] = invitationService.createGuestInvitations.mock.calls;
      expect(callArgs.emails).toEqual(emails);

      const response = JSON.parse(res.body);
      expect(response.guestInvitations).toHaveLength(5);
      expect(response.invitationUrls).toHaveLength(5);

      // Verify each email has a corresponding invitation
      emails.forEach(email => {
        expect(response.invitationUrls.some((urlObj: any) => urlObj.email === email)).toBe(true);
      });
    });
  });
  describe('GET /invitations/guests', () => {
    it('should return guest invitations list with default pagination', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const mockGuestInvitations = {
        guestInvitations: [
          {
            id: new UUID(),
            tenantId: userPayload.tenantId,
            email: 'guest1@example.com',
            token: 'guest-token-123',
            linkExpiresAt: new Date('2025-12-31T23:59:59.999Z'),
            accountExpiresAt: new Date('2026-12-31T23:59:59.999Z'),
            purpose: 'Guest access',
            acceptedAt: null,
            acceptedUserId: null,
            revokedAt: null,
            revokedBy: null,
            createdAt: new Date('2025-09-12T10:00:00.000Z'),
            updatedAt: new Date('2025-09-12T10:00:00.000Z'),
            createdBy: userPayload.userId,
            updatedBy: userPayload.userId,
            isDeleted: false,
            roleIds: [],
            groupIds: [],
            roles: [],
            groups: [],
          },
        ],
        pagination: { total: 1, page: 1, limit: 20 },
        analytics: {
          totalInvitations: 1,
          pending: 1,
          accepted: 0,
          expired: 0,
        },
      };

      invitationService.getGuestInvitations.mockResolvedValue(mockGuestInvitations);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      // Update: assert parts instead of strict equality and include analytics presence
      expect(response.guestInvitations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: expect.any(String),
            attributes: expect.objectContaining({
              email: 'guest1@example.com',
              purpose: 'Guest access',
              linkExpiresAt: expect.any(String),
              accountExpiresAt: expect.any(String),
              acceptedAt: null,
              revokedAt: null,
              roles: expect.any(Array),
              groups: expect.any(Array),
            }),
          }),
        ]),
      );
      expect(response.pagination).toEqual({ total: 1, page: 1, limit: 20 });
      expect(response).toHaveProperty('analytics');

      expect(invitationService.getGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: userPayload.tenantId.attributes.value,
          pagination: { page: 1, limit: 20 },
          filters: { tenantId: userPayload.tenantId.attributes.value },
        }),
      );
    });

    it('should handle pagination parameters', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const mockResponse = {
        guestInvitations: [],
        pagination: {
          total: 50,
          page: 2,
          limit: 10,
        },
        analytics: { totalInvitations: 0, pending: 0, accepted: 0, expired: 0 },
      };

      invitationService.getGuestInvitations.mockResolvedValue(mockResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests?page=2&limit=10',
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

      expect(invitationService.getGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: userPayload.tenantId.attributes.value,
          pagination: { page: 2, limit: 10 },
          filters: { tenantId: userPayload.tenantId.attributes.value },
        }),
      );
    });

    it('should handle sorting parameters', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const mockResponse = {
        guestInvitations: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
        },
        analytics: { totalInvitations: 0, pending: 0, accepted: 0, expired: 0 },
      };

      invitationService.getGuestInvitations.mockResolvedValue(mockResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests?sortBy=email&sortDir=asc',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);

      expect(invitationService.getGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: userPayload.tenantId.attributes.value,
          pagination: { page: 1, limit: 20 },
          filters: { tenantId: userPayload.tenantId.attributes.value },
          sort: { field: 'email', direction: 'asc' },
        }),
      );
    });

    it('should handle status filter', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockResponse = {
        guestInvitations: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
        },
        analytics: { totalInvitations: 0, pending: 0, accepted: 0, expired: 0 },
      };

      invitationService.getGuestInvitations.mockResolvedValue(mockResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests?status=pending&status=accepted',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);

      expect(invitationService.getGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: userPayload.tenantId.attributes.value,
          pagination: { page: 1, limit: 20 },
          filters: {
            tenantId: userPayload.tenantId.attributes.value,
            status: ['pending', 'accepted'],
          },
        }),
      );
    });

    it('should handle email filter', async ({ userPayload }: { userPayload: AppTokenPayload }) => {
      const mockResponse = {
        guestInvitations: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
        },
        analytics: { totalInvitations: 0, pending: 0, accepted: 0, expired: 0 },
      };

      invitationService.getGuestInvitations.mockResolvedValue(mockResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests?email=guest@example.com',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);

      expect(invitationService.getGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: userPayload.tenantId.attributes.value,
          pagination: { page: 1, limit: 20 },
          filters: {
            tenantId: userPayload.tenantId.attributes.value,
            email: 'guest@example.com',
          },
        }),
      );
    });

    it('should handle search parameter', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const mockResponse = {
        guestInvitations: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
        },
        analytics: { totalInvitations: 0, pending: 0, accepted: 0, expired: 0 },
      };

      invitationService.getGuestInvitations.mockResolvedValue(mockResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests?search=team',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
    });

    it('should validate pagination and sort parameters', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      // invalid pagination
      const res1 = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests?page=0&limit=101',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res1.statusCode).toBe(400);

      // invalid sort
      const res2 = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests?sortBy=invalidField&sortDir=invalidDir',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res2.statusCode).toBe(400);
    });

    it('should handle service errors', async () => {
      invitationService.getGuestInvitations.mockRejectedValue(new Error('Database error'));
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(500);
    });

    it('should return empty list when no guest invitations found', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const mockResponse = {
        guestInvitations: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
        },
        analytics: {
          totalInvitations: 0,
          pending: 0,
          accepted: 0,
          expired: 0,
        },
      };

      invitationService.getGuestInvitations.mockResolvedValue(mockResponse);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      expect(response.guestInvitations).toEqual([]);
      expect(response.pagination.total).toBe(0);
    });
  });

  describe('GET /invitations/:id', () => {
    it('should return invitation details when found and map to DTO shape', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      // Rebuild fastify to use provided payload
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const id = new UUID();
      const token = generateAuthToken(userPayload.userId);

      const serviceResult = {
        invitationDetails: {
          id: id,
          tenantId: userPayload.tenantId,
          purpose: 'Team invite',
          token: 'tok-abc',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date('2030-01-01T00:00:00.000Z'),
          revokedAt: null,
          lastUsedAt: null,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          isDeleted: false,
          roles: [{ id: new UUID().attributes.value, name: 'Role A', description: 'desc' }],
          groups: [{ id: new UUID().attributes.value, name: 'Group A', description: 'gdesc' }],
        },
        analytics: { totalUsage: 3, lastUsedAt: null, daysLeftToExpire: 10 },
        recentUsages: [
          { usedAt: new Date('2025-01-02T00:00:00.000Z'), location: 'New York, NY', count: 2 },
        ],
      };

      (invitationService.getInvitationById as any).mockResolvedValueOnce(serviceResult);

      const res = await fastify.inject({
        method: 'GET',
        url: `/invitations/${id.attributes.value}`,
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);

      // Service should be called with (id: UUID, principal, tenantId: UUID)
      expect(invitationService.getInvitationById).toHaveBeenCalledWith(
        expect.any(UUID),
        expect.objectContaining({ authenticated: true, tenantId: userPayload.tenantId }),
        userPayload.tenantId,
      );

      // Top-level fields
      expect(body.id).toBe(serviceResult.invitationDetails.id.attributes.value);
      expect(typeof body.createdAt).toBe('string');

      // Attributes mapping
      expect(body.attributes).toEqual(
        expect.objectContaining({
          tenantId: serviceResult.invitationDetails.tenantId.attributes.value,
          purpose: 'Team invite',
          token: 'tok-abc',
          targetAudience: 'MY_AGENCY_USERS',
          isDeleted: false,
        }),
      );
      expect(body.attributes.expiresAt).toBe(
        serviceResult.invitationDetails.expiresAt.toISOString(),
      );
      expect(body.attributes.revokedAt).toBeNull();
      expect(body.attributes.lastUsedAt).toBeNull();

      // Roles & groups
      expect(body.attributes.roles).toHaveLength(1);
      expect(body.attributes.roles[0]).toEqual(
        expect.objectContaining({ name: 'Role A', description: 'desc' }),
      );
      expect(body.attributes.groups).toHaveLength(1);
      expect(body.attributes.groups[0]).toEqual(
        expect.objectContaining({ name: 'Group A', description: 'gdesc' }),
      );

      // Analytics & usage
      expect(body.attributes.analytics.totalUsage).toBe(3);
      expect(body.attributes.analytics.lastUsedAt).toBeNull();
      expect(body.attributes.analytics.daysLeftToExpire).toBe(10);
      expect(body.attributes.recentUsages).toHaveLength(1);
      expect(body.attributes.recentUsages[0]).toEqual(
        expect.objectContaining({ location: 'New York, NY', count: 2 }),
      );
      expect(typeof body.attributes.recentUsages[0].usedAt).toBe('string');
    });

    it('should return 404 when invitation is not found', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const id = new UUID();
      const token = generateAuthToken(userPayload.userId);
      (invitationService.getInvitationById as any).mockResolvedValueOnce(null);

      const res = await fastify.inject({
        method: 'GET',
        url: `/invitations/${id.attributes.value}`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(404);
    });

    it('should return 400 for invalid UUID param', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const token = generateAuthToken(userPayload.userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/invitations/not-a-uuid`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe('GET /invitations/guests/:id', () => {
    it('should return guest invitation details when found and map to DTO shape', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      // Rebuild fastify to use provided payload
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const id = new UUID();
      const token = generateAuthToken(userPayload.userId);

      const now = new Date('2025-01-01T00:00:00.000Z');
      const linkExp = new Date('2025-12-31T23:59:59.000Z');
      const acctExp = new Date('2026-12-31T23:59:59.000Z');

      const serviceResult = {
        id: id,
        tenantId: userPayload.tenantId,
        email: 'guest@example.com',
        token: 'guest-token-123',
        linkExpiresAt: linkExp,
        accountExpiresAt: acctExp,
        purpose: 'Guest invite',
        acceptedAt: null,
        acceptedUserId: null,
        revokedAt: null,
        revokedBy: null,
        createdAt: now,
        updatedAt: now,
        createdBy: new UUID(),
        updatedBy: new UUID(),
        isDeleted: false,
        roles: [{ id: new UUID(), name: 'Viewer', description: null }],
        groups: [{ id: new UUID(), name: 'Guests', description: 'Guest grp' }],
      };

      (invitationService.getGuestInvitationById as any).mockResolvedValueOnce(serviceResult);

      const res = await fastify.inject({
        method: 'GET',
        url: `/invitations/guests/${id.attributes.value}`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);

      // Service should be called with (id: UUID, principal, tenantId: UUID)
      expect(invitationService.getGuestInvitationById).toHaveBeenCalledWith(
        expect.any(UUID),
        expect.objectContaining({ authenticated: true, tenantId: userPayload.tenantId }),
        userPayload.tenantId,
      );

      // Top-level fields
      expect(body.id).toBe(serviceResult.id.attributes.value);
      expect(typeof body.createdAt).toBe('string');
      expect(typeof body.updatedAt).toBe('string');
      expect(body.createdBy).toBe(serviceResult.createdBy.attributes.value);
      expect(body.updatedBy).toBe(serviceResult.updatedBy.attributes.value);

      // Attributes mapping
      expect(body.attributes).toEqual(
        expect.objectContaining({
          tenantId: serviceResult.tenantId.attributes.value,
          email: 'guest@example.com',
          token: 'guest-token-123',
          purpose: 'Guest invite',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
        }),
      );
      expect(body.attributes.linkExpiresAt).toBe(linkExp.toISOString());
      expect(body.attributes.accountExpiresAt).toBe(acctExp.toISOString());

      // Roles & groups
      expect(body.attributes.roles).toHaveLength(1);
      expect(body.attributes.roles[0]).toEqual(
        expect.objectContaining({ name: 'Viewer', description: null }),
      );
      expect(body.attributes.groups).toHaveLength(1);
      expect(body.attributes.groups[0]).toEqual(
        expect.objectContaining({ name: 'Guests', description: 'Guest grp' }),
      );
    });

    it('should return 404 when guest invitation is not found', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const id = new UUID();
      const token = generateAuthToken(userPayload.userId);
      (invitationService.getGuestInvitationById as any).mockResolvedValueOnce(null);

      const res = await fastify.inject({
        method: 'GET',
        url: `/invitations/guests/${id.attributes.value}`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(404);
    });

    it('should return 400 for invalid UUID param', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const token = generateAuthToken(userPayload.userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/invitations/guests/not-a-uuid`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  // New tests for GET /invitations (user invitations)
  describe('GET /invitations', () => {
    it('should return user invitations with default pagination and analytics', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const mockResponse = {
        userInvitations: [
          {
            id: new UUID().attributes.value,
            tenantId: userPayload.tenantId.attributes.value,
            purpose: 'Team invite',
            token: 'token-123',
            targetAudience: 'MY_AGENCY_USERS' as const,
            expiresAt: new Date('2025-12-31T23:59:59.999Z'),
            revokedAt: null,
            revokedBy: null,
            lastUsedAt: null,
            createdAt: new Date('2025-09-12T10:00:00.000Z'),
            roles: [],
            groups: [],
          },
        ],
        pagination: { total: 1, page: 1, limit: 20 },
        analytics: {
          totalInvitations: 1,
          active: 1,
          revoked: 0,
          expired: 0,
          expiring: 0,
          unused: 1,
          totalUsers: 1,
        },
      };

      invitationService.getUserInvitations.mockResolvedValue(mockResponse);

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      expect(response.userInvitations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: expect.any(String),
            attributes: expect.objectContaining({
              purpose: 'Team invite',
              targetAudience: 'MY_AGENCY_USERS',
              roles: expect.any(Array),
              groups: expect.any(Array),
            }),
          }),
        ]),
      );
      expect(response.pagination).toEqual({ total: 1, page: 1, limit: 20 });
      expect(response.analytics).toEqual(
        expect.objectContaining({
          totalInvitations: 1,
          active: 1,
          revoked: 0,
          expired: 0,
          expiring: 0,
          unused: 1,
          totalUsers: 1,
        }),
      );

      expect(invitationService.getUserInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: userPayload.tenantId.attributes.value,
          pagination: expect.objectContaining({ limit: 20, offset: 0 }),
          filters: { tenantId: userPayload.tenantId.attributes.value },
        }),
      );
    });

    it('should handle pagination and compute offset', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      invitationService.getUserInvitations.mockResolvedValue({
        userInvitations: [],
        pagination: { total: 50, page: 2, limit: 10 },
        analytics: {
          totalInvitations: 50,
          active: 25,
          revoked: 5,
          expired: 10,
          expiring: 5,
          unused: 5,
          totalUsers: 30,
        },
      });

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations?page=2&limit=10',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(invitationService.getUserInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: userPayload.tenantId.attributes.value,
          pagination: expect.objectContaining({ limit: 10, offset: 10 }),
          filters: { tenantId: userPayload.tenantId.attributes.value },
        }),
      );
    });

    it('should handle sorting parameters', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      invitationService.getUserInvitations.mockResolvedValue({
        userInvitations: [],
        pagination: { total: 0, page: 1, limit: 20 },
        analytics: {
          totalInvitations: 0,
          active: 0,
          revoked: 0,
          expired: 0,
          expiring: 0,
          unused: 0,
          totalUsers: 0,
        },
      });

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations?sortBy=expiresAt&sortDir=desc',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode).toBe(200);

      expect(invitationService.getUserInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          sort: { field: 'expiresAt', direction: 'desc' },
        }),
      );
    });

    it('should handle filters (status, roleIds, groupIds)', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      invitationService.getUserInvitations.mockResolvedValue({
        userInvitations: [],
        pagination: { total: 0, page: 1, limit: 20 },
        analytics: {
          totalInvitations: 0,
          active: 0,
          revoked: 0,
          expired: 0,
          expiring: 0,
          unused: 0,
          totalUsers: 0,
        },
      });

      const roleId = new UUID().attributes.value;
      const groupId = new UUID().attributes.value;
      const token = generateAuthToken(userPayload.userId);

      const res = await fastify.inject({
        method: 'GET',
        url: `/invitations?status=pending&roleIds=${roleId}&groupIds=${groupId}`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(invitationService.getUserInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            tenantId: userPayload.tenantId.attributes.value,
            status: ['pending'],
            roleIds: [roleId],
            groupIds: [groupId],
          }),
        }),
      );
    });

    it('should handle search parameter', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      invitationService.getUserInvitations.mockResolvedValue({
        userInvitations: [],
        pagination: { total: 0, page: 1, limit: 20 },
        analytics: {
          totalInvitations: 0,
          active: 0,
          revoked: 0,
          expired: 0,
          expiring: 0,
          unused: 0,
          totalUsers: 0,
        },
      });

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations?search=team',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
    });

    it('should validate pagination and sort parameters', async () => {
      const userId = new UUID();
      const token = generateAuthToken(userId);

      // invalid pagination
      const res1 = await fastify.inject({
        method: 'GET',
        url: '/invitations?page=0&limit=101',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res1.statusCode).toBe(400);

      // invalid sort
      const res2 = await fastify.inject({
        method: 'GET',
        url: '/invitations?sortBy=invalidField&sortDir=invalidDir',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res2.statusCode).toBe(400);
    });

    it('should handle service errors', async () => {
      invitationService.getUserInvitations.mockRejectedValue(new Error('DB error'));
      const userId = new UUID();
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(500);
    });

    it('should return empty list when no user invitations found', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      invitationService.getUserInvitations.mockResolvedValue({
        userInvitations: [],
        pagination: { total: 0, page: 1, limit: 20 },
        analytics: {
          totalInvitations: 0,
          active: 0,
          revoked: 0,
          expired: 0,
          expiring: 0,
          unused: 0,
          totalUsers: 0,
        },
      });

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);
      expect(response.userInvitations).toEqual([]);
      expect(response.pagination.total).toBe(0);
    });
  });

  describe('POST /me/change-password', () => {
    it('changes password successfully', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      // Ensure fastify instance has proper payload
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const internalUser = createMockUser({ email: 'john.doe@example.com' });
      userService.getUserById.mockResolvedValue(internalUser);

      const repo = fastify.diContainer
        .externalAuthRepo as unknown as MockedObject<IOauth2Repository>;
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
        'john.doe@example.com',
        'OldPass123!',
        'NewPass123!',
      );
    });

    it('rejects when new and confirm passwords mismatch', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      userService.getUserById.mockResolvedValue(createMockUser());
      const repo = fastify.diContainer
        .externalAuthRepo as unknown as MockedObject<IOauth2Repository>;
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

    it('returns 409 when current password is incorrect', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      userService.getUserById.mockResolvedValue(createMockUser({ email: 'john.doe@example.com' }));
      const repo = fastify.diContainer
        .externalAuthRepo as unknown as MockedObject<IOauth2Repository>;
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
    });

    it('returns 400 when user not found internally', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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
    });

    it('validates newPassword minimum length', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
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
  });
  describe('POST /invitations/extend', () => {
    it('extends invitation expiration successfully', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      // ensure instance uses provided payload
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      (invitationService.extendInvitationExpiration as any).mockResolvedValueOnce(undefined);

      const token = generateAuthToken(userPayload.userId);
      const body = {
        newExpiresAt: new Date(Date.now() + 86400000).toISOString().slice(0, 10), // date format
        invitationIds: [new UUID().attributes.value, new UUID().attributes.value],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/extend',
        payload: body,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      const json = JSON.parse(res.body);
      expect(json).toEqual({ message: 'Invitation expiration extended successfully' });
      expect(invitationService.extendInvitationExpiration).toHaveBeenCalledWith(
        expect.any(Date),
        expect.arrayContaining([expect.any(UUID), expect.any(UUID)]),
        expect.objectContaining({ tenantId: userPayload.tenantId }),
      );
    });

    it('validates date format for newExpiresAt', async () => {
      const token = generateAuthToken(new UUID());
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/extend',
        payload: { newExpiresAt: 'invalid-date', invitationIds: [new UUID().attributes.value] },
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode).toBe(400);
      expect(invitationService.extendInvitationExpiration).not.toHaveBeenCalled();
    });

    it('validates UUIDs in invitationIds', async () => {
      const token = generateAuthToken(new UUID());
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/extend',
        payload: { newExpiresAt: new Date().toISOString().slice(0, 10), invitationIds: ['bad'] },
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode).toBe(400);
      expect(invitationService.extendInvitationExpiration).not.toHaveBeenCalled();
    });

    it('propagates service errors', async () => {
      (invitationService.extendInvitationExpiration as any).mockRejectedValueOnce(
        new Error('Service failure'),
      );
      const token = generateAuthToken(new UUID());
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/extend',
        payload: {
          newExpiresAt: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
          invitationIds: [new UUID().attributes.value],
        },
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode).toBe(500);
    });
  });
  describe('POST /invitations/revoke', () => {
    it('should revoke invitations successfully', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const id1 = new UUID().attributes.value;
      const id2 = new UUID().attributes.value;

      // Success path
      invitationService.revokeInvitations.mockResolvedValue(undefined as any);

      const token = generateAuthToken(userPayload.userId);
      const { tenantId } = userPayload;

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/revoke',
        payload: { invitationIds: [id1, id2] },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body).toEqual({ message: 'Invitations revoked successfully' });

      // Assert service call with UUID objects and principal
      expect(invitationService.revokeInvitations).toHaveBeenCalledTimes(1);
      const [[callIds, callTenantId, callPrincipal]] =
        invitationService.revokeInvitations.mock.calls;
      expect(Array.isArray(callIds)).toBe(true);
      expect(callIds).toHaveLength(2);
      expect(callIds[0]).toEqual(
        expect.objectContaining({ attributes: expect.objectContaining({ value: id1 }) }),
      );
      expect(callIds[1]).toEqual(
        expect.objectContaining({ attributes: expect.objectContaining({ value: id2 }) }),
      );
      expect(callTenantId).toEqual(tenantId);
      expect(callPrincipal).toEqual(
        expect.objectContaining({
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        }),
      );
    });

    it('should validate UUID format for invitationIds', async () => {
      const token = generateAuthToken(new UUID());
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/revoke',
        payload: { invitationIds: ['invalid-uuid'] },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
      expect(invitationService.revokeInvitations).not.toHaveBeenCalled();
    });

    it('should require at least one invitation id', async () => {
      const token = generateAuthToken(new UUID());
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/revoke',
        payload: { invitationIds: [] },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
      expect(invitationService.revokeInvitations).not.toHaveBeenCalled();
    });

    it('should validate required field invitationIds', async () => {
      const token = generateAuthToken(new UUID());
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/revoke',
        payload: {},
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
      expect(invitationService.revokeInvitations).not.toHaveBeenCalled();
    });

    it('should handle service errors', async () => {
      invitationService.revokeInvitations.mockRejectedValue(new Error('Service error'));

      const token = generateAuthToken(new UUID());
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/revoke',
        payload: { invitationIds: [new UUID().attributes.value] },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(500);
      expect(invitationService.revokeInvitations).toHaveBeenCalledTimes(1);
    });
  });

  describe('DELETE /invitations', () => {
    it('should delete invitations successfully', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      const id1 = new UUID().attributes.value;
      const id2 = new UUID().attributes.value;

      // Success path
      invitationService.deleteInvitations.mockResolvedValue(undefined as any);

      const token = generateAuthToken(userPayload.userId);
      const { tenantId } = userPayload;

      const res = await fastify.inject({
        method: 'DELETE',
        url: '/invitations',
        payload: { invitationIds: [id1, id2] },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body).toEqual({ message: 'Invitations deleted successfully' });

      // Assert service call with UUID objects and principal
      expect(invitationService.deleteInvitations).toHaveBeenCalledTimes(1);
      const [[callIds, callTenantId, callPrincipal]] =
        invitationService.deleteInvitations.mock.calls;
      expect(Array.isArray(callIds)).toBe(true);
      expect(callIds).toHaveLength(2);
      expect(callIds[0]).toEqual(
        expect.objectContaining({ attributes: expect.objectContaining({ value: id1 }) }),
      );
      expect(callIds[1]).toEqual(
        expect.objectContaining({ attributes: expect.objectContaining({ value: id2 }) }),
      );
      expect(callTenantId).toEqual(tenantId);
      expect(callPrincipal).toEqual(
        expect.objectContaining({
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        }),
      );
    });

    it('should validate UUID format for invitationIds', async () => {
      const token = generateAuthToken(new UUID());
      const res = await fastify.inject({
        method: 'DELETE',
        url: '/invitations',
        payload: { invitationIds: ['invalid-uuid'] },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
      expect(invitationService.deleteInvitations).not.toHaveBeenCalled();
    });

    it('should require at least one invitation id', async () => {
      const token = generateAuthToken(new UUID());
      const res = await fastify.inject({
        method: 'DELETE',
        url: '/invitations',
        payload: { invitationIds: [] },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
      expect(invitationService.deleteInvitations).not.toHaveBeenCalled();
    });

    it('should validate required field invitationIds', async () => {
      const token = generateAuthToken(new UUID());
      const res = await fastify.inject({
        method: 'DELETE',
        url: '/invitations',
        payload: {},
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
      expect(invitationService.deleteInvitations).not.toHaveBeenCalled();
    });

    it('should handle service errors', async () => {
      invitationService.deleteInvitations.mockRejectedValue(new Error('Service error'));

      const token = generateAuthToken(new UUID());
      const res = await fastify.inject({
        method: 'DELETE',
        url: '/invitations',
        payload: { invitationIds: [new UUID().attributes.value] },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(500);
      expect(invitationService.deleteInvitations).toHaveBeenCalledTimes(1);
    });
  });

  describe('POST /invitations/guests/revoke', () => {
    it('should revoke multiple guest invitations and map to DTO list', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      const ids = [new UUID(), new UUID()];
      const now = new Date('2025-09-20T12:00:00.000Z');

      const revoked = ids.map(id => ({
        id: id,
        tenantId: userPayload.tenantId,
        email: `guest-${id.attributes.value.slice(0, 6)}@example.com`,
        token: `tok-${id.attributes.value.slice(0, 8)}`,
        linkExpiresAt: new Date('2026-01-01T00:00:00.000Z'),
        accountExpiresAt: new Date('2027-01-01T00:00:00.000Z'),
        purpose: 'Test',
        acceptedAt: null,
        acceptedUserId: null,
        revokedAt: now,
        revokedBy: userPayload.userId,
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
        updatedAt: now,
        createdBy: userPayload.userId,
        updatedBy: userPayload.userId,
        isDeleted: false,
        roles: [],
        groups: [],
      }));

      (invitationService.revokeGuestInvitation as any).mockResolvedValueOnce(revoked);

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests/revoke',
        payload: { invitationIds: ids.map(x => x.attributes.value) },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      // Service is called with (ids: UUID[], principal, tenantId: UUID)
      expect(invitationService.revokeGuestInvitation).toHaveBeenCalledWith(
        expect.arrayContaining([expect.any(UUID), expect.any(UUID)]),
        expect.objectContaining({ authenticated: true }),
        userPayload.tenantId,
      );

      const body = JSON.parse(res.body);
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(2);
      // Basic DTO mapping checks
      expect(body[0]).toEqual(
        expect.objectContaining({
          id: revoked[0].id.attributes.value,
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
          createdBy: revoked[0].createdBy.attributes.value,
          updatedBy: revoked[0].updatedBy.attributes.value,
          attributes: expect.objectContaining({
            email: revoked[0].email,
            token: revoked[0].token,
            linkExpiresAt: revoked[0].linkExpiresAt.toISOString(),
            accountExpiresAt: revoked[0].accountExpiresAt.toISOString(),
            revokedAt: now.toISOString(),
            revokedBy: revoked[0].revokedBy.attributes.value,
          }),
        }),
      );
    });

    it('should validate UUID array for invitationIds', async () => {
      const token = generateAuthToken(new UUID());

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests/revoke',
        payload: { invitationIds: ['not-a-uuid'] },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
    });

    it('should return 400 when no invitations were revoked (BadValueError)', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      (invitationService.revokeGuestInvitation as any).mockRejectedValueOnce(
        new BadValueError('no_invites_revoked'),
      );

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests/revoke',
        payload: { invitationIds: [new UUID().attributes.value] },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
    });

    it('should return 500 on generic service error', async ({
      userPayload,
    }: {
      userPayload: AppTokenPayload;
    }) => {
      fastify = buildFastifyWithUserService(userService, invitationService, userPayload);
      await fastify.ready();

      (invitationService.revokeGuestInvitation as any).mockRejectedValueOnce(
        new Error('unexpected'),
      );

      const token = generateAuthToken(userPayload.userId);
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests/revoke',
        payload: { invitationIds: [new UUID().attributes.value] },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(500);
    });
  });
});
