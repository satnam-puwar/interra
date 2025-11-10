import type { TermsAndConditionsAttributes } from '@domain/entities/terms-and-conditions';
import { TermsAndConditions } from '@domain/entities/terms-and-conditions';
import type { ITermsAndConditionsService } from '@domain/interfaces/terms-and-conditions-service';
import type {
  IEntraRepository,
  IEntraService,
  IGroupService,
  IModuleService,
  IOauth2Repository,
  IOauth2Service,
  IRoleService,
  IStaffService,
  ITenantService,
  IUserService,
} from '@domain/interfaces';
import type { IInvitationService } from '@domain/interfaces/invitation-service';
import type { IUserMfaService } from '@domain/interfaces/user-mfa-service';
import type { IAuthorizationManagementService, IAuthorizationService } from '@intterra/authz';
import type { AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IdentityServiceDIContainer } from 'di';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../tests/server-factory';
import termsAndConditionsRoutes from './terms-and-conditions';

// Mock the getAuthenticatedUser function
vi.mock('@intterra/http/middleware/authn/fastify-authn', () => ({
  getAuthenticatedUser: vi.fn(),
}));

const jwtSecret =
  'f2a6f8b9e1c4d7e0a3b5c7d9e2f4a6b8c0d2e4f6a8b0c2d4e6f8a0b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d3e5f7a9b';

// Helper to create a mock Terms & Conditions
function createMockTermsAndConditions(overrides: Partial<TermsAndConditionsAttributes> = {}): TermsAndConditions {
  const tenantId = new UUID('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f');
  const createdBy = new UUID('a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d');

  return new TermsAndConditions(
    {
      tenantId: tenantId.attributes.value,
      version: '1.0',
      locale: 'en',
      title: 'Terms and Conditions',
      bodyHtml: '<h1>Terms and Conditions</h1><p>Test content</p>',
      effectiveAt: new Date('2025-09-09T12:00:00Z'),
      isActive: true,
      ...overrides,
    },
    {
      id: new UUID('c7f15a23-8d5e-4f6b-9a8f-4e2d9b6c8e5f'),
      createdAt: new Date('2025-09-09T10:00:00Z'),
      updatedAt: new Date('2025-09-09T11:00:00Z'),
      createdBy,
      updatedBy: createdBy,
    },
  );
}

// Helper to build Fastify test server with mocked dependencies
function buildFastifyWithTermsService(
  termsAndConditionsService: MockedObject<ITermsAndConditionsService>,
  userPayload: AppTokenPayload,
): FastifyInstance {
  const fastify = buildFastifyTestServer();

  // Mock all required DI container services
  const mockUserService: MockedObject<IUserService> = {
    createUser: vi.fn(),
    getUserById: vi.fn(),
    getUserByEmail: vi.fn(),
    updateUser: vi.fn(),
    setUserStatus: vi.fn(),
    getUsers: vi.fn(),
    deleteUser: vi.fn(),
    extendAccountExpiry: vi.fn(),
  };

  const mockExternalUserService: MockedObject<IOauth2Service> = {
    externalAuthUrl: vi.fn(),
    getLogoutUrl: vi.fn(),
    handleCallback: vi.fn(),
    externalAuthUserCreate: vi.fn(),
    sendForgotPasswordLink: vi.fn(),
  };

  const mockExternalAuthRepo: MockedObject<IOauth2Repository> = {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    getLogoutUrl: vi.fn(),
    createAuthExternalUser: vi.fn(),
    updateAuthExternalUserEmail: vi.fn(),
    deleteAuthExternalUser: vi.fn(),
    createAuthExternalStaff: vi.fn(),
    sendForgotPasswordUrl: vi.fn(),
    verifyUserPassword: vi.fn(),
    changeUserPassword: vi.fn(),
    sendAccountStatusEmail: vi.fn(),
    deleteExternalTenant: vi.fn(),
    createExternalTenant: vi.fn(),
    sendMagicLoginEmail: vi.fn(),
  };

  const mockTenantService: MockedObject<ITenantService> = {
    createTenant: vi.fn(),
    getTenantById: vi.fn(),
    updateTenant: vi.fn(),
    setTenantStatus: vi.fn(),
    setTenantPublicStatus: vi.fn(),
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
    getGroupMembers: vi.fn(),
    addUsersToGroup: vi.fn(),
    removeUserFromGroup: vi.fn(),
  };

  const mockRoleService: MockedObject<IRoleService> = {
    getRoleById: vi.fn(),
    getRolesPaginated: vi.fn(),
  };

  const mockAuthorizationService: MockedObject<IAuthorizationService> = {
    can: vi.fn(),
    enforceOrThrow: vi.fn(),
  };

  const mockAuthorizationManagementService: MockedObject<IAuthorizationManagementService> = {
    addUserToGroup: vi.fn(),
    removeUserFromGroup: vi.fn(),
    createFineGrainedPolicy: vi.fn(),
    deleteFineGrainedPolicy: vi.fn(),
    createCoarseGrainedPolicy: vi.fn(),
    deleteCoarseGrainedPolicy: vi.fn(),
  };

  const mockEntraUserService: MockedObject<IEntraService> = {
    checkUserExists: vi.fn(),
  };

  const mockEntraAuthRepo: MockedObject<IEntraRepository> = {
    checkUserByEmail: vi.fn(),
  };

  const mockModuleService: MockedObject<IModuleService> = {
    getAllModules: vi.fn(),
    getModuleById: vi.fn(),
  };

  const mockStaffService: MockedObject<IStaffService> = {
    createStaff: vi.fn(),
    assignTenantsToStaff: vi.fn(),
  };

  const mockInvitationService: MockedObject<IInvitationService> = {
    createInvitationLink: vi.fn(),
    createGuestInvitations: vi.fn(),
    getGuestInvitations: vi.fn(),
    getUserInvitations: vi.fn(),
    extendGuestInvitationExpiry: vi.fn(),
    extendInvitationExpiration: vi.fn(),
    deleteGuestInvitation: vi.fn(),
    getInvitationById: vi.fn(),
    getGuestInvitationById: vi.fn(),
    revokeGuestInvitation: vi.fn(),
    revokeInvitations: vi.fn(),
    deleteInvitations: vi.fn(),
    acceptGuestInvitation: vi.fn(),
    acceptInvitation: vi.fn(),
    exportInvitationsToExcel: vi.fn(),
    exportGuestInvitationsToExcel: vi.fn(),
    getGuestInvitationByToken: vi.fn(),
  };
  const mockUserMfaService: MockedObject<IUserMfaService> = {
    addMfa: vi.fn(),
    getMfaByUserId: vi.fn(),
  };

  // Add a mock notificationService to satisfy the DI container type
  const mockNotificationService = {
    sendNotification: vi.fn(),
    getNotificationPreferences: vi.fn(),
    updateNotificationPreferences: vi.fn(),
    // Add other methods as needed for your tests
  };

  const diContainer: IdentityServiceDIContainer = {
    userService: mockUserService,
    termsAndConditionsService,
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
    userMfaService: mockUserMfaService,
    staffService: mockStaffService,
    invitationService: mockInvitationService,
    passwordPolicy: {} as any,
    defaultPasswordPolicy: {} as any,
    notificationService: mockNotificationService,
    staffTenantRepo: {} as any,
    user2FaService: {} as any,
  };

  fastify.decorate('diContainer', diContainer);
  fastify.decorateRequest('diContainer', { getter: () => diContainer });
  fastify.decorateRequest('userPayload', {
    getter: () => userPayload,
  });
  fastify.register(termsAndConditionsRoutes, { prefix: '/tenants/:tenantId/terms-and-conditions' });
  return fastify;
}

describe('Terms and Conditions routes', () => {
  let termsAndConditionsService: MockedObject<ITermsAndConditionsService>;
  let fastify: FastifyInstance;
  let userPayload: AppTokenPayload;
  let mockGetAuthenticatedUser: any;

  beforeEach(async () => {
    // Setup mock for getAuthenticatedUser
    const { getAuthenticatedUser } = await import('@intterra/http/middleware/authn/fastify-authn');
    mockGetAuthenticatedUser = getAuthenticatedUser as any;

    termsAndConditionsService = {
      getLatestTerms: vi.fn(),
      upsertTerms: vi.fn(),
      enableTerms: vi.fn(),
      disableTerms: vi.fn(),
    };

    userPayload = {
      userId: new UUID('a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),
      tenantId: new UUID('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f'),
      sessionId: 'session',
      email: 'fake@example.com',
      externalAuthUserId: 'external',
      iat: Math.floor(Date.now() / 1000),
      roles: ['user'],
    };

    mockGetAuthenticatedUser.mockReturnValue(userPayload);

    fastify = buildFastifyWithTermsService(termsAndConditionsService, userPayload);
    await fastify.ready();
  });

  describe('GET /terms-and-conditions', () => {
    it('should return latest terms and conditions for authenticated user tenant', async () => {
      // Arrange
      const mockTerms = createMockTermsAndConditions();
      const { tenantId } = userPayload;

      termsAndConditionsService.getLatestTerms.mockResolvedValue(mockTerms);

      const token = jwt.sign(userPayload, jwtSecret);

      // Act
      const response = await fastify.inject({
        method: 'GET',
        url: `/tenants/${tenantId.attributes.value}/terms-and-conditions`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(termsAndConditionsService.getLatestTerms).toHaveBeenCalledWith(tenantId, 'en');

      const body = JSON.parse(response.body);
      expect(body).toEqual({
        id: 'c7f15a23-8d5e-4f6b-9a8f-4e2d9b6c8e5f',
        createdAt: '2025-09-09T10:00:00.000Z',
        updatedAt: '2025-09-09T11:00:00.000Z',
        createdBy: 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
        updatedBy: 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d',
        attributes: {
          tenantId: 'b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f',
          version: '1.0',
          locale: 'en',
          title: 'Terms and Conditions',
          bodyHtml: '<h1>Terms and Conditions</h1><p>Test content</p>',
          effectiveAt: '2025-09-09T12:00:00.000Z',
          isActive: true,
        },
      });
    });

    it('should return latest terms and conditions with custom locale', async () => {
      // Arrange
      const mockTerms = createMockTermsAndConditions({ locale: 'es' });
      const { tenantId } = userPayload;

      termsAndConditionsService.getLatestTerms.mockResolvedValue(mockTerms);

      const token = jwt.sign(userPayload, jwtSecret);

      // Act
      const response = await fastify.inject({
        method: 'GET',
        url: `/tenants/${tenantId.attributes.value}/terms-and-conditions?locale=es`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(termsAndConditionsService.getLatestTerms).toHaveBeenCalledWith(tenantId, 'es');

      const body = JSON.parse(response.body);
      expect(body.attributes.locale).toBe('es');
    });

    it('should return 404 when no terms and conditions found for tenant', async () => {
      // Arrange
      const { tenantId } = userPayload;
      termsAndConditionsService.getLatestTerms.mockResolvedValue(null);

      const token = jwt.sign(userPayload, jwtSecret);

      // Act
      const response = await fastify.inject({
        method: 'GET',
        url: `/tenants/${tenantId.attributes.value}/terms-and-conditions`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      // Assert
      expect(response.statusCode).toBe(404);
      expect(termsAndConditionsService.getLatestTerms).toHaveBeenCalledWith(tenantId, 'en');

      const body = JSON.parse(response.body);
      expect(body).toEqual({
        statusCode: 404,
        error: 'Not Found',
        message: 'No Terms & Conditions found for this tenant',
      });
    });

    it('should return 500 when service throws an error', async () => {
      // Arrange
      const { tenantId } = userPayload;
      termsAndConditionsService.getLatestTerms.mockRejectedValue(new Error('Database error'));

      const token = jwt.sign(userPayload, jwtSecret);

      // Act
      const response = await fastify.inject({
        method: 'GET',
        url: `/tenants/${tenantId.attributes.value}/terms-and-conditions`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      // Assert
      expect(response.statusCode).toBe(500);
      expect(termsAndConditionsService.getLatestTerms).toHaveBeenCalledWith(tenantId, 'en');

      const body = JSON.parse(response.body);
      expect(body).toEqual({
        statusCode: 500,
        error: 'Internal Server Error',
        message: 'Database error',
      });
    });

    it('should handle empty locale parameter correctly', async () => {
      // Arrange
      const mockTerms = createMockTermsAndConditions();
      const { tenantId } = userPayload;

      termsAndConditionsService.getLatestTerms.mockResolvedValue(mockTerms);

      const token = jwt.sign(userPayload, jwtSecret);

      // Act
      const response = await fastify.inject({
        method: 'GET',
        url: `/tenants/${tenantId.attributes.value}/terms-and-conditions?locale=`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(termsAndConditionsService.getLatestTerms).toHaveBeenCalledWith(tenantId, '');
    });

    it('should handle different tenant IDs correctly', async () => {
      // Arrange
      const differentTenantId = new UUID('a1b2c3d4-e5f6-7890-abcd-ef1234567890');
      const differentTenantPayload = {
        ...userPayload,
        tenantId: differentTenantId,
      };

      const mockTerms = createMockTermsAndConditions({
        tenantId: differentTenantId.attributes.value,
      });

      termsAndConditionsService.getLatestTerms.mockResolvedValue(mockTerms);

      // Mock the getAuthenticatedUser to return different tenant
      mockGetAuthenticatedUser.mockReturnValueOnce(differentTenantPayload);

      const token = jwt.sign(differentTenantPayload, jwtSecret);

      // Act
      const response = await fastify.inject({
        method: 'GET',
        url: `/tenants/${differentTenantId.attributes.value}/terms-and-conditions`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(termsAndConditionsService.getLatestTerms).toHaveBeenCalledWith(differentTenantId, 'en');

      const body = JSON.parse(response.body);
      expect(body.attributes.tenantId).toBe(differentTenantId.attributes.value);
    });
  });

  describe('PATCH /:id/enable', () => {
    it('should enable terms and conditions by ID', async () => {
      // Arrange
      const mockTerms = createMockTermsAndConditions();
      const termsId = 'c7f15a23-8d5e-4f6b-9a8f-4e2d9b6c8e5f';

      termsAndConditionsService.enableTerms.mockResolvedValue(mockTerms);

      const token = jwt.sign(userPayload, jwtSecret);

      // Act
      const response = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${userPayload.tenantId.attributes.value}/terms-and-conditions/${termsId}/enable`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(termsAndConditionsService.enableTerms).toHaveBeenCalledWith(
        termsId,
        userPayload.tenantId.attributes.value,
        userPayload.userId.attributes.value,
      );

      const body = JSON.parse(response.body);
      expect(body.id).toBeDefined();
      expect(body.attributes).toBeDefined();
      expect(body.attributes.isActive).toBe(true);
    });

    it('should return 403 when user does not have access to the tenant', async () => {
      // Arrange
      const termsId = 'c7f15a23-8d5e-4f6b-9a8f-4e2d9b6c8e5f';
      const differentTenantId = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890'; // Valid UUID format

      const token = jwt.sign(userPayload, jwtSecret);

      // Act
      const response = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${differentTenantId}/terms-and-conditions/${termsId}/enable`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      // Assert
      expect(response.statusCode).toBe(403);
      expect(termsAndConditionsService.enableTerms).not.toHaveBeenCalled();

      const body = JSON.parse(response.body);
      expect(body.statusCode).toBe(403);
      expect(body.error).toBe('Forbidden');
      expect(body.message).toBe('Access denied to this tenant');
    });

    it('should return 404 when terms and conditions not found', async () => {
      // Arrange
      const { NotFoundError: notFoundError } = await import('@intterra/errors');
      const termsId = 'f0f0f0f0-f0f0-f0f0-f0f0-f0f0f0f0f0f0'; // Valid UUID format

      termsAndConditionsService.enableTerms.mockRejectedValue(
        new notFoundError(`Terms & Conditions with ID ${termsId} not found`),
      );

      const token = jwt.sign(userPayload, jwtSecret);

      // Act
      const response = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${userPayload.tenantId.attributes.value}/terms-and-conditions/${termsId}/enable`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      // Assert
      // The global error handler should catch NotFoundError and return 404
      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.statusCode).toBe(404);
      expect(body.error).toBe('Not Found');
      expect(body.message).toBe(`Terms & Conditions with ID ${termsId} not found`);
    });

    it('should return 500 for unexpected errors', async () => {
      // Arrange
      const termsId = 'c7f15a23-8d5e-4f6b-9a8f-4e2d9b6c8e5f';

      termsAndConditionsService.enableTerms.mockRejectedValue(new Error('Database error'));

      const token = jwt.sign(userPayload, jwtSecret);

      // Act
      const response = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${userPayload.tenantId.attributes.value}/terms-and-conditions/${termsId}/enable`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      // Assert
      // The global error handler should catch generic errors and return 500
      expect(response.statusCode).toBe(500);
      const body = JSON.parse(response.body);
      expect(body.statusCode).toBe(500);
      expect(body.error).toBe('Internal Server Error');
      expect(body.message).toBe('Failed to enable Terms & Conditions');
    });
  });

  describe('PATCH /:id/disable', () => {
    it('should disable terms and conditions by ID', async () => {
      // Arrange
      const mockTerms = createMockTermsAndConditions({ isActive: false });
      const termsId = 'c7f15a23-8d5e-4f6b-9a8f-4e2d9b6c8e5f';

      termsAndConditionsService.disableTerms.mockResolvedValue(mockTerms);

      const token = jwt.sign(userPayload, jwtSecret);

      // Act
      const response = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${userPayload.tenantId.attributes.value}/terms-and-conditions/${termsId}/disable`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(termsAndConditionsService.disableTerms).toHaveBeenCalledWith(
        termsId,
        userPayload.tenantId.attributes.value,
        userPayload.userId.attributes.value,
      );

      const body = JSON.parse(response.body);
      expect(body.id).toBeDefined();
      expect(body.attributes).toBeDefined();
      expect(body.attributes.isActive).toBe(false);
    });

    it('should return 403 when user does not have access to the tenant', async () => {
      // Arrange
      const termsId = 'c7f15a23-8d5e-4f6b-9a8f-4e2d9b6c8e5f';
      const differentTenantId = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890'; // Valid UUID format

      const token = jwt.sign(userPayload, jwtSecret);

      // Act
      const response = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${differentTenantId}/terms-and-conditions/${termsId}/disable`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      // Assert
      expect(response.statusCode).toBe(403);
      expect(termsAndConditionsService.disableTerms).not.toHaveBeenCalled();

      const body = JSON.parse(response.body);
      expect(body.statusCode).toBe(403);
      expect(body.error).toBe('Forbidden');
      expect(body.message).toBe('Access denied to this tenant');
    });

    it('should return 404 when terms and conditions not found', async () => {
      // Arrange
      const { NotFoundError: notFoundError } = await import('@intterra/errors');
      const termsId = 'f0f0f0f0-f0f0-f0f0-f0f0-f0f0f0f0f0f0'; // Valid UUID format

      termsAndConditionsService.disableTerms.mockRejectedValue(
        new notFoundError(`Terms & Conditions with ID ${termsId} not found`),
      );

      const token = jwt.sign(userPayload, jwtSecret);

      // Act
      const response = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${userPayload.tenantId.attributes.value}/terms-and-conditions/${termsId}/disable`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      // Assert
      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.statusCode).toBe(404);
      expect(body.error).toBe('Not Found');
      expect(body.message).toBe(`Terms & Conditions with ID ${termsId} not found`);
    });

    it('should return 500 for unexpected errors', async () => {
      // Arrange
      const termsId = 'c7f15a23-8d5e-4f6b-9a8f-4e2d9b6c8e5f';

      termsAndConditionsService.disableTerms.mockRejectedValue(new Error('Database error'));

      const token = jwt.sign(userPayload, jwtSecret);

      // Act
      const response = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${userPayload.tenantId.attributes.value}/terms-and-conditions/${termsId}/disable`,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      // Assert
      expect(response.statusCode).toBe(500);
      const body = JSON.parse(response.body);
      expect(body.statusCode).toBe(500);
      expect(body.error).toBe('Internal Server Error');
      expect(body.message).toBe('Failed to disable Terms & Conditions');
    });
  });
});
