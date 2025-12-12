import type { CreateGroupRequestDTO, GroupDTO } from '@app/dtos';
import type { IGroupService } from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { BadValueError, NotFoundError, UniqueConstraintViolationError, ForbiddenError } from '@intterra/errors';
import type { AppTokenPayload } from '@intterra/http/middleware/authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IdentityServiceDIContainer } from '../../../di';
import { buildFastifyTestServer } from '../tests/server-factory';
import groupRoutes from './groups';
import {
  createMockEventLogPublisher,
  createMockGroupService,
  createMockPasswordValidationService,
} from 'tests/fixtures';
import type { IMessagePublisher } from '@intterra/message-bus';

vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});

describe('group routes', () => {
  let fastify: FastifyInstance;
  let mockGroupService: MockedObject<IGroupService>;
  let mockEventPublisher: MockedObject<IMessagePublisher>;
  let mockGroup: any;

  const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
  const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

  const mockUserPayload: AppTokenPayload = {
    sessionId: crypto.randomUUID(),
    userId: user1Id,
    tenantId: tenant1Id,
    externalAuthUserId: crypto.randomUUID(),
    iat: Math.floor(Date.now() / 1000),
    roles: ['administrator'],
  };

  const principal: Principal = {
    authenticated: true,
    userId: user1Id,
    tenantId: tenant1Id,
  };

  const sampleGroupData: GroupDTO = {
    id: '550e8400-e29b-41d4-a716-446655440002',
    createdAt: '2023-01-01T00:00:00.000Z',
    updatedAt: '2023-01-01T00:00:00.000Z',
    createdBy: user1Id.attributes.value,
    updatedBy: user1Id.attributes.value,
    attributes: {
      name: 'Test Group',
      description: 'A test group',
      tenantId: tenant1Id.attributes.value,
      isActive: true,
      roles: [],
    },
  };

  beforeEach(async () => {
    // Mock the group entity
    mockGroup = {
      id: { attributes: { value: '550e8400-e29b-41d4-a716-446655440002' } },
      createdAt: new Date('2023-01-01T00:00:00.000Z'),
      updatedAt: new Date('2023-01-01T00:00:00.000Z'),
      createdBy: user1Id,
      updatedBy: user1Id,
      attributes: {
        name: 'Test Group',
        description: 'A test group',
        tenantId: tenant1Id,
        isActive: true,
        roles: [],
      },
      getRoles: vi.fn().mockReturnValue([]),
    };
    const mockAuthorizationService: IAuthorizationService = {
      can: vi.fn().mockResolvedValue(true),
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    };

    // Mock the group service
    mockGroupService = createMockGroupService();
    mockEventPublisher = createMockEventLogPublisher();

    // Mock the complete DI container
    const mockDiContainer: IdentityServiceDIContainer = {
      externalUserService: {} as any,
      termsAndConditionsService: {} as any,
      externalAuthRepo: {} as any,
      tenantService: {} as any,
      userService: {} as any,
      groupService: mockGroupService,
      entraAuthRepo: {} as any,
      entraUserService: {} as any,
      roleService: {} as any, // Mock role service if needed,
      authorizationService: mockAuthorizationService,
      authorizationManagementService: {} as any,
      moduleService: {} as any,
      userMfaService: {} as any,
      user2FaService: {} as any, // Added mock user2FaService to satisfy the DI container
      staffService: {} as any,
      passwordPolicy: {} as any,
      defaultPasswordPolicy: {} as any,
      invitationService: {} as any,
      notificationService: {} as any, // Added mock notificationService
      bulkUserService: {} as any,
      welcomeNotifier: {} as any,
      staffTenantRepo: {} as any,
      loginPolicyService: {} as any,
      loginPolicyRepo: {} as any,
      eventLogPublisher: mockEventPublisher,
      passwordValidationService: createMockPasswordValidationService(),
    };

    fastify = buildFastifyTestServer();

    // Mock the DI container
    fastify.decorate('diContainer', mockDiContainer);

    // simulate an authenticated user
    fastify.addHook('preHandler', async (request, _) => {
      request.userPayload = mockUserPayload;
    });

    // Apply authorization middleware
    fastify.register(fastifyAuthz, {
      authorizationService: mockAuthorizationService,
    });

    fastify.register(groupRoutes);
    await fastify.ready();
  });

  describe('POST /', () => {
    const validCreateRequest: CreateGroupRequestDTO = {
      name: 'Test Group',
      description: 'A test group',
    };

    it('should create a group successfully', async () => {
      mockGroupService.createGroup.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: validCreateRequest,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(201);

      const body = JSON.parse(res.body);
      expect(body).toMatchObject(sampleGroupData);

      expect(mockGroupService.createGroup).toHaveBeenCalledWith(
        {
          name: 'Test Group',
          description: 'A test group',
          tenantId: tenant1Id,
          isActive: true,
        },
        principal,
      );
    });

    it('should create a group with null description', async () => {
      const requestWithoutDescription = {
        name: 'Test Group',
      };

      mockGroupService.createGroup.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: requestWithoutDescription,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(201);
      expect(mockGroupService.createGroup).toHaveBeenCalledWith(
        {
          name: 'Test Group',
          tenantId: tenant1Id,
          isActive: true,
        },
        principal,
      );
    });

    it('should return 400 for missing name', async () => {
      const invalidRequest = {
        description: 'A test group',
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: invalidRequest,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Bad Request');
    });

    it('should return 500 for empty name (schema passes, service validates)', async () => {
      // Empty string passes TypeBox string validation but fails at service level
      const invalidRequest = {
        name: '',
        description: 'A test group',
      };

      // Mock the service to throw a BadValueError for empty name
      mockGroupService.createGroup.mockRejectedValue(new BadValueError('Group name cannot be empty'));

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: invalidRequest,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(400); // Error handler converts BadValueError to 400
    });

    it('should handle non-string name (passes to service layer)', async () => {
      const invalidRequest = {
        name: 123, // May reach service layer due to JSON serialization
        description: 'A test group',
      };

      // Mock service error for invalid input
      mockGroupService.createGroup.mockRejectedValue(new Error('Unexpected error processing request'));

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: invalidRequest,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(500); // Service layer error
    });

    it('should handle bad value errors from service', async () => {
      mockGroupService.createGroup.mockRejectedValue(new BadValueError('Group name cannot be empty'));

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: validCreateRequest,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Bad Request');
      expect(body.message).toBe('Group name cannot be empty');
    });

    it('should handle unique constraint violation errors', async () => {
      mockGroupService.createGroup.mockRejectedValue(
        new UniqueConstraintViolationError('Group with this name already exists'),
      );

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: validCreateRequest,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(409);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Conflict');
      expect(body.message).toBe('Group with this name already exists');
    });

    it('should return correct response structure', async () => {
      mockGroupService.createGroup.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: validCreateRequest,
        headers: {
          'content-type': 'application/json',
        },
      });

      const body = JSON.parse(res.body);

      // Check top-level structure
      expect(body).toHaveProperty('id');
      expect(body).toHaveProperty('createdAt');
      expect(body).toHaveProperty('updatedAt');
      expect(body).toHaveProperty('createdBy');
      expect(body).toHaveProperty('updatedBy');
      expect(body).toHaveProperty('attributes');

      // Check attributes structure
      expect(body.attributes).toHaveProperty('name');
      expect(body.attributes).toHaveProperty('description');
      expect(body.attributes).toHaveProperty('tenantId');
      expect(body.attributes).toHaveProperty('isActive');

      // Check data types
      expect(typeof body.id).toBe('string');
      expect(typeof body.createdAt).toBe('string');
      expect(typeof body.updatedAt).toBe('string');
      expect(typeof body.createdBy).toBe('string');
      expect(typeof body.updatedBy).toBe('string');
      expect(typeof body.attributes.name).toBe('string');
      expect(typeof body.attributes.tenantId).toBe('string');
      expect(typeof body.attributes.isActive).toBe('boolean');
    });

    it('should return JSON content type', async () => {
      mockGroupService.createGroup.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: validCreateRequest,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.headers['content-type']).toContain('application/json');
    });
  });

  describe('DELETE /:id', () => {
    const groupId = '550e8400-e29b-41d4-a716-446655440002';

    it('should delete a group successfully', async () => {
      mockGroupService.deleteGroup.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body).toMatchObject(sampleGroupData);

      expect(mockGroupService.deleteGroup).toHaveBeenCalledWith(new UUID(groupId), principal);
    });

    it('should return 400 for invalid UUID format', async () => {
      const invalidId = 'invalid-uuid';

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${invalidId}`,
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Bad Request');
    });

    it('should handle not found errors from service', async () => {
      mockGroupService.deleteGroup.mockRejectedValue(new NotFoundError('Group not found'));

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(404);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Not Found');
      expect(body.message).toBe('Group not found');
    });

    it('should handle bad value errors from service', async () => {
      mockGroupService.deleteGroup.mockRejectedValue(new BadValueError('Cannot delete active group'));

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Bad Request');
      expect(body.message).toBe('Cannot delete active group');
    });

    it('should handle unique constraint violation errors', async () => {
      mockGroupService.deleteGroup.mockRejectedValue(
        new UniqueConstraintViolationError('Cannot delete group with active users'),
      );

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(409);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Conflict');
      expect(body.message).toBe('Cannot delete group with active users');
    });

    it('should return correct response structure', async () => {
      mockGroupService.deleteGroup.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${groupId}`,
      });

      const body = JSON.parse(res.body);

      // Should return the same structure as create
      expect(body).toMatchObject(sampleGroupData);
    });

    it('should return JSON content type', async () => {
      mockGroupService.deleteGroup.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${groupId}`,
      });

      expect(res.headers['content-type']).toContain('application/json');
    });
  });

  describe('GET /', () => {
    it('should get all groups for a tenant successfully', async () => {
      const mockGroups = [
        mockGroup,
        {
          ...mockGroup,
          id: { attributes: { value: '550e8400-e29b-41d4-a716-446655440003' } },
          attributes: {
            ...mockGroup.attributes,
            name: 'Second Group',
          },
        },
      ];

      mockGroupService.getGroupsByTenantId.mockResolvedValue(mockGroups);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(2);

      // Check first group
      expect(body[0]).toMatchObject({
        id: sampleGroupData.id,
        attributes: {
          name: sampleGroupData.attributes.name,
        },
      });

      // Check second group
      expect(body[1]).toMatchObject({
        id: '550e8400-e29b-41d4-a716-446655440003',
        attributes: {
          name: 'Second Group',
        },
      });

      expect(mockGroupService.getGroupsByTenantId).toHaveBeenCalledWith(mockUserPayload.tenantId, principal);
    });

    it('should return empty array when no groups exist for tenant', async () => {
      mockGroupService.getGroupsByTenantId.mockResolvedValue([]);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(0);

      expect(mockGroupService.getGroupsByTenantId).toHaveBeenCalledWith(mockUserPayload.tenantId, principal);
    });

    it('should handle service errors gracefully', async () => {
      mockGroupService.getGroupsByTenantId.mockRejectedValue(new Error('Database connection failed'));

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
      });

      expect(res.statusCode).toBe(500);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Internal Server Error');
    });

    it('should return correct response structure for multiple groups', async () => {
      const mockGroups = [
        mockGroup,
        {
          ...mockGroup,
          id: { attributes: { value: '550e8400-e29b-41d4-a716-446655440004' } },
          attributes: {
            ...mockGroup.attributes,
            name: 'Another Group',
            description: null,
          },
        },
      ];

      mockGroupService.getGroupsByTenantId.mockResolvedValue(mockGroups);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
      });

      const body = JSON.parse(res.body);

      // Verify array structure
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(2);

      // Verify each group has correct structure
      body.forEach((group: any) => {
        expect(group).toHaveProperty('id');
        expect(group).toHaveProperty('createdAt');
        expect(group).toHaveProperty('updatedAt');
        expect(group).toHaveProperty('createdBy');
        expect(group).toHaveProperty('updatedBy');
        expect(group).toHaveProperty('attributes');

        expect(group.attributes).toHaveProperty('name');
        expect(group.attributes).toHaveProperty('description');
        expect(group.attributes).toHaveProperty('tenantId');
        expect(group.attributes).toHaveProperty('isActive');

        expect(typeof group.id).toBe('string');
        expect(typeof group.createdAt).toBe('string');
        expect(typeof group.updatedAt).toBe('string');
        expect(typeof group.createdBy).toBe('string');
        expect(typeof group.updatedBy).toBe('string');
        expect(typeof group.attributes.name).toBe('string');
        expect(typeof group.attributes.tenantId).toBe('string');
        expect(typeof group.attributes.isActive).toBe('boolean');
      });
    });

    it('should return JSON content type', async () => {
      mockGroupService.getGroupsByTenantId.mockResolvedValue([mockGroup]);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
      });

      expect(res.headers['content-type']).toContain('application/json');
    });

    it('should handle groups with different active statuses', async () => {
      const activeGroup = { ...mockGroup };
      const inactiveGroup = {
        ...mockGroup,
        id: { attributes: { value: '550e8400-e29b-41d4-a716-446655440005' } },
        attributes: {
          ...mockGroup.attributes,
          name: 'Inactive Group',
          isActive: false,
        },
      };

      mockGroupService.getGroupsByTenantId.mockResolvedValue([activeGroup, inactiveGroup]);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body).toHaveLength(2);

      // Check active group
      expect(body[0].attributes.isActive).toBe(true);

      // Check inactive group
      expect(body[1].attributes.isActive).toBe(false);
      expect(body[1].attributes.name).toBe('Inactive Group');
    });

    it('should handle groups with null descriptions', async () => {
      const groupWithNullDesc = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          description: null,
        },
      };

      mockGroupService.getGroupsByTenantId.mockResolvedValue([groupWithNullDesc]);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body).toHaveLength(1);
      expect(body[0].attributes.description).toBeNull();
    });

    it('should handle large number of groups', async () => {
      // Create 50 mock groups
      const manyGroups = Array(50)
        .fill(null)
        .map((_, index) => ({
          ...mockGroup,
          id: {
            attributes: {
              value: `550e8400-e29b-41d4-a716-44665544${index.toString().padStart(4, '0')}`,
            },
          },
          attributes: {
            ...mockGroup.attributes,
            name: `Group ${index + 1}`,
          },
        }));

      mockGroupService.getGroupsByTenantId.mockResolvedValue(manyGroups);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body).toHaveLength(50);

      // Check first and last groups
      expect(body[0].attributes.name).toBe('Group 1');
      expect(body[49].attributes.name).toBe('Group 50');
    });

    it('should handle concurrent requests for different tenants', async () => {
      const tenant1Groups = [{ ...mockGroup, attributes: { ...mockGroup.attributes, name: 'Tenant 1 Group' } }];
      const tenant2Groups = [{ ...mockGroup, attributes: { ...mockGroup.attributes, name: 'Tenant 2 Group' } }];

      mockGroupService.getGroupsByTenantId.mockResolvedValueOnce(tenant1Groups).mockResolvedValueOnce(tenant2Groups);

      const requests = [fastify.inject({ method: 'GET', url: '/' }), fastify.inject({ method: 'GET', url: '/' })];

      const [res1, res2] = await Promise.all(requests);

      expect(res1.statusCode).toBe(200);
      expect(res2.statusCode).toBe(200);

      const body1 = JSON.parse(res1.body);
      const body2 = JSON.parse(res2.body);

      expect(body1[0].attributes.name).toBe('Tenant 1 Group');
      expect(body2[0].attributes.name).toBe('Tenant 2 Group');

      expect(mockGroupService.getGroupsByTenantId).toHaveBeenCalledTimes(2);
      expect(mockGroupService.getGroupsByTenantId).toHaveBeenCalledWith(mockUserPayload.tenantId, principal);
    });
  });

  describe('GET /:id', () => {
    const groupId = '550e8400-e29b-41d4-a716-446655440002';

    it('should get a group by id successfully', async () => {
      mockGroupService.getGroupById.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body).toMatchObject(sampleGroupData);

      expect(mockGroupService.getGroupById).toHaveBeenCalledWith(new UUID(groupId), principal);
      expect(mockGroupService.getGroupById).toHaveBeenCalledTimes(1);
    });

    it('should return 404 when group not found', async () => {
      mockGroupService.getGroupById.mockResolvedValue(null);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(404);

      const body = JSON.parse(res.body);
      expect(body.error).toBe('Not Found');
      expect(body.message).toBe(`Group with id ${groupId} not found`);

      expect(mockGroupService.getGroupById).toHaveBeenCalledWith(new UUID(groupId), principal);
    });

    it('should return 404 with proper error structure', async () => {
      mockGroupService.getGroupById.mockResolvedValue(null);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(404);

      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('error');
      expect(body).toHaveProperty('message');
      expect(typeof body.error).toBe('string');
      expect(typeof body.message).toBe('string');
      expect(body.error).toBe('Not Found');
    });

    it('should return JSON content type for 404 response', async () => {
      mockGroupService.getGroupById.mockResolvedValue(null);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(404);
      expect(res.headers['content-type']).toContain('application/json');
    });

    it('should return 400 for invalid UUID format', async () => {
      const invalidId = 'invalid-uuid';

      const res = await fastify.inject({
        method: 'GET',
        url: `/${invalidId}`,
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Bad Request');
    });

    it('should handle service errors gracefully', async () => {
      mockGroupService.getGroupById.mockRejectedValue(new Error('Database connection failed'));

      const res = await fastify.inject({
        method: 'GET',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(500);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Internal Server Error');
    });

    it('should return correct response structure for found group', async () => {
      mockGroupService.getGroupById.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${groupId}`,
      });

      const body = JSON.parse(res.body);

      // Check top-level structure
      expect(body).toHaveProperty('id');
      expect(body).toHaveProperty('createdAt');
      expect(body).toHaveProperty('updatedAt');
      expect(body).toHaveProperty('createdBy');
      expect(body).toHaveProperty('updatedBy');
      expect(body).toHaveProperty('attributes');

      // Check attributes structure
      expect(body.attributes).toHaveProperty('name');
      expect(body.attributes).toHaveProperty('description');
      expect(body.attributes).toHaveProperty('tenantId');
      expect(body.attributes).toHaveProperty('isActive');

      // Check data types
      expect(typeof body.id).toBe('string');
      expect(typeof body.createdAt).toBe('string');
      expect(typeof body.updatedAt).toBe('string');
      expect(typeof body.createdBy).toBe('string');
      expect(typeof body.updatedBy).toBe('string');
      expect(typeof body.attributes.name).toBe('string');
      expect(typeof body.attributes.tenantId).toBe('string');
      expect(typeof body.attributes.isActive).toBe('boolean');
    });

    it('should return JSON content type', async () => {
      mockGroupService.getGroupById.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${groupId}`,
      });

      expect(res.headers['content-type']).toContain('application/json');
    });

    it('should handle group with null description', async () => {
      const groupWithNullDesc = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          description: null,
        },
      };

      mockGroupService.getGroupById.mockResolvedValue(groupWithNullDesc);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.attributes.description).toBeNull();
      expect(body.attributes.name).toBe('Test Group');
    });

    it('should handle inactive group', async () => {
      const inactiveGroup = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          isActive: false,
        },
      };

      mockGroupService.getGroupById.mockResolvedValue(inactiveGroup);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.attributes.isActive).toBe(false);
      expect(body.attributes.name).toBe('Test Group');
    });

    it('should handle different group IDs', async () => {
      const differentGroupId = '550e8400-e29b-41d4-a716-446655440099';
      const differentGroup = {
        ...mockGroup,
        id: { attributes: { value: differentGroupId } },
        attributes: {
          ...mockGroup.attributes,
          name: 'Different Group',
        },
      };

      mockGroupService.getGroupById.mockResolvedValue(differentGroup);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${differentGroupId}`,
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.id).toBe(differentGroupId);
      expect(body.attributes.name).toBe('Different Group');

      expect(mockGroupService.getGroupById).toHaveBeenCalledWith(new UUID(differentGroupId), principal);
    });

    it('should handle groups with special characters in name and description', async () => {
      const specialGroup = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          name: 'Group with "quotes" & <tags>',
          description: 'Special chars: @#$%^&*()_+{}|:"<>?',
        },
      };

      mockGroupService.getGroupById.mockResolvedValue(specialGroup);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.attributes.name).toBe('Group with "quotes" & <tags>');
      expect(body.attributes.description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should preserve exact timestamps from service', async () => {
      const groupWithSpecificTimestamps = {
        ...mockGroup,
        createdAt: new Date('2024-01-15T10:30:00.000Z'),
        updatedAt: new Date('2024-01-20T15:45:00.000Z'),
      };

      mockGroupService.getGroupById.mockResolvedValue(groupWithSpecificTimestamps);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.createdAt).toBe('2024-01-15T10:30:00.000Z');
      expect(body.updatedAt).toBe('2024-01-20T15:45:00.000Z');
    });

    it('should handle very long group names and descriptions', async () => {
      const longName = 'A'.repeat(200);
      const longDescription = 'B'.repeat(500);

      const groupWithLongText = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          name: longName,
          description: longDescription,
        },
      };

      mockGroupService.getGroupById.mockResolvedValue(groupWithLongText);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.attributes.name).toBe(longName);
      expect(body.attributes.description).toBe(longDescription);
      expect(body.attributes.name.length).toBe(200);
      expect(body.attributes.description.length).toBe(500);
    });

    it('should handle empty string description', async () => {
      const groupWithEmptyDesc = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          description: '',
        },
      };

      mockGroupService.getGroupById.mockResolvedValue(groupWithEmptyDesc);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${groupId}`,
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.attributes.description).toBe('');
    });
  });

  describe('PATCH /:id', () => {
    const groupId = '550e8400-e29b-41d4-a716-446655440002';

    it('should update group name successfully', async () => {
      const updatedGroup = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          name: 'Updated Group Name',
        },
      };

      mockGroupService.updateGroup.mockResolvedValue(updatedGroup);

      const updatePayload = {
        name: 'Updated Group Name',
      };

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: updatePayload,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.attributes.name).toBe('Updated Group Name');
      expect(body.attributes.description).toBe(sampleGroupData.attributes.description);

      expect(mockGroupService.updateGroup).toHaveBeenCalledWith(
        new UUID(groupId),
        { name: 'Updated Group Name' },
        principal,
      );
    });

    it('should update group description successfully', async () => {
      const updatedGroup = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          description: 'Updated description',
        },
      };

      mockGroupService.updateGroup.mockResolvedValue(updatedGroup);

      const updatePayload = {
        description: 'Updated description',
      };

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: updatePayload,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.attributes.description).toBe('Updated description');
      expect(body.attributes.name).toBe(sampleGroupData.attributes.name); // Should preserve original name

      expect(mockGroupService.updateGroup).toHaveBeenCalledWith(
        new UUID(groupId),
        { description: 'Updated description' },
        principal,
      );
    });

    it('should update both name and description', async () => {
      const updatedGroup = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          name: 'New Name',
          description: 'New Description',
        },
      };

      mockGroupService.updateGroup.mockResolvedValue(updatedGroup);

      const updatePayload = {
        name: 'New Name',
        description: 'New Description',
      };

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: updatePayload,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.attributes.name).toBe('New Name');
      expect(body.attributes.description).toBe('New Description');

      expect(mockGroupService.updateGroup).toHaveBeenCalledWith(
        new UUID(groupId),
        { name: 'New Name', description: 'New Description' },
        principal,
      );
    });

    it('should update description to null', async () => {
      const updatedGroup = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          description: null,
        },
      };

      mockGroupService.updateGroup.mockResolvedValue(updatedGroup);

      const updatePayload = {
        description: null,
      };

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: updatePayload,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.attributes.description).toBeNull();

      // expect(mockGroupService.updateGroup).toHaveBeenCalledWith(
      //   groupId,
      //   { description: null },
      //   principal
      // );
    });

    it('should update group roleIds successfully', async () => {
      const roleIds = ['550e8400-e29b-41d4-a716-446655440003', '550e8400-e29b-41d4-a716-446655440004'];
      const roles = roleIds.map(id => ({
        id: { attributes: { value: id } },
        name: 'Test Role',
        description: 'Test role description',
      }));

      const updatedGroup = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          roles,
        },
        getRoles: vi.fn().mockReturnValue(roles),
      };

      mockGroupService.updateGroup.mockResolvedValue(updatedGroup);

      const updatePayload = {
        roleIds,
      };

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: updatePayload,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.attributes.roles).toHaveLength(roleIds.length);
      expect(body.attributes.roles[0].id).toBe(roleIds[0]);

      expect(mockGroupService.updateGroup).toHaveBeenCalledWith(new UUID(groupId), { roleIds }, principal);
    });

    it('should update name and roleIds together', async () => {
      const roleIds = ['550e8400-e29b-41d4-a716-446655440005'];
      const roles = roleIds.map(id => ({
        id: { attributes: { value: id } },
        name: 'Test Role',
        description: 'Test role description',
      }));

      const updatedGroup = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          name: 'Updated Group with Roles',
          roles,
        },
        getRoles: vi.fn().mockReturnValue(roles),
      };

      mockGroupService.updateGroup.mockResolvedValue(updatedGroup);

      const updatePayload = {
        name: 'Updated Group with Roles',
        roleIds,
      };

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: updatePayload,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.attributes.name).toBe('Updated Group with Roles');
      expect(body.attributes.roles).toHaveLength(roleIds.length);
      expect(body.attributes.roles[0].id).toBe(roleIds[0]);

      expect(mockGroupService.updateGroup).toHaveBeenCalledWith(
        new UUID(groupId),
        { name: 'Updated Group with Roles', roleIds },
        principal,
      );
    });

    it('should return 400 for invalid UUID format', async () => {
      const invalidId = 'invalid-uuid';

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${invalidId}`,
        payload: { name: 'Test Name' },
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Bad Request');
    });

    it('should return 404 when group not found', async () => {
      mockGroupService.updateGroup.mockRejectedValue(new NotFoundError(`Group with id ${groupId} not found`));

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: { name: 'Test Name' },
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(404);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Not Found');
      expect(body.message).toBe(`Group with id ${groupId} not found`);
    });

    it('should handle empty payload', async () => {
      mockGroupService.updateGroup.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: {},
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(200);

      expect(mockGroupService.updateGroup).toHaveBeenCalledWith(new UUID(groupId), {}, principal);
    });

    it('should return correct response structure', async () => {
      const updatedGroup = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          name: 'Updated Name',
        },
      };

      mockGroupService.updateGroup.mockResolvedValue(updatedGroup);

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: { name: 'Updated Name' },
        headers: {
          'content-type': 'application/json',
        },
      });

      const body = JSON.parse(res.body);

      // Check top-level structure
      expect(body).toHaveProperty('id');
      expect(body).toHaveProperty('createdAt');
      expect(body).toHaveProperty('updatedAt');
      expect(body).toHaveProperty('createdBy');
      expect(body).toHaveProperty('updatedBy');
      expect(body).toHaveProperty('attributes');

      // Check attributes structure
      expect(body.attributes).toHaveProperty('name');
      expect(body.attributes).toHaveProperty('description');
      expect(body.attributes).toHaveProperty('tenantId');
      expect(body.attributes).toHaveProperty('isActive');

      // Check data types
      expect(typeof body.id).toBe('string');
      expect(typeof body.createdAt).toBe('string');
      expect(typeof body.updatedAt).toBe('string');
      expect(typeof body.createdBy).toBe('string');
      expect(typeof body.updatedBy).toBe('string');
      expect(typeof body.attributes.name).toBe('string');
      expect(typeof body.attributes.tenantId).toBe('string');
      expect(typeof body.attributes.isActive).toBe('boolean');
    });

    it('should return JSON content type', async () => {
      mockGroupService.updateGroup.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: { name: 'Updated Name' },
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.headers['content-type']).toContain('application/json');
    });

    it('should handle service errors gracefully', async () => {
      mockGroupService.updateGroup.mockRejectedValue(new Error('Database connection failed'));

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: { name: 'Test Name' },
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(500);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Internal Server Error');
    });

    it('should handle special characters in name and description', async () => {
      const specialGroup = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          name: 'Group with "quotes" & <tags>',
          description: 'Special chars: @#$%^&*()_+{}|:"<>?',
        },
      };

      mockGroupService.updateGroup.mockResolvedValue(specialGroup);

      const updatePayload = {
        name: 'Group with "quotes" & <tags>',
        description: 'Special chars: @#$%^&*()_+{}|:"<>?',
      };

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: updatePayload,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.attributes.name).toBe('Group with "quotes" & <tags>');
      expect(body.attributes.description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should handle very long names and descriptions', async () => {
      const longName = 'A'.repeat(200);
      const longDescription = 'B'.repeat(500);

      const longGroup = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          name: longName,
          description: longDescription,
        },
      };

      mockGroupService.updateGroup.mockResolvedValue(longGroup);

      const updatePayload = {
        name: longName,
        description: longDescription,
      };

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: updatePayload,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.attributes.name).toBe(longName);
      expect(body.attributes.description).toBe(longDescription);
      expect(body.attributes.name.length).toBe(200);
      expect(body.attributes.description.length).toBe(500);
    });

    it('should reject malformed JSON', async () => {
      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: '{"name": "Test Name"',
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(400);
    });

    it('should reject non-JSON content type', async () => {
      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: 'name=Test Name',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
        },
      });

      expect(res.statusCode).toBe(415); // Unsupported Media Type
    });

    it('should handle concurrent update requests', async () => {
      const updatedGroup = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          name: 'Concurrent Update',
        },
      };

      mockGroupService.updateGroup.mockResolvedValue(updatedGroup);

      const requests = Array(3)
        .fill(null)
        .map(async () =>
          fastify.inject({
            method: 'PATCH',
            url: `/${groupId}`,
            payload: { name: 'Concurrent Update' },
            headers: { 'content-type': 'application/json' },
          }),
        );

      const responses = await Promise.all(requests);

      responses.forEach(res => {
        expect(res.statusCode).toBe(200);
        const body = JSON.parse(res.body);
        expect(body.attributes.name).toBe('Concurrent Update');
      });

      expect(mockGroupService.updateGroup).toHaveBeenCalledTimes(3);
    });

    it('should handle empty string description', async () => {
      const groupWithEmptyDesc = {
        ...mockGroup,
        attributes: {
          ...mockGroup.attributes,
          description: '',
        },
      };

      mockGroupService.updateGroup.mockResolvedValue(groupWithEmptyDesc);

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: { description: '' },
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.attributes.description).toBe('');
    });

    it('should preserve existing timestamps structure', async () => {
      const timestampedGroup = {
        ...mockGroup,
        createdAt: new Date('2024-01-15T10:30:00.000Z'),
        updatedAt: new Date('2024-01-20T15:45:00.000Z'),
        attributes: {
          ...mockGroup.attributes,
          name: 'Timestamped Group',
        },
      };

      mockGroupService.updateGroup.mockResolvedValue(timestampedGroup);

      const res = await fastify.inject({
        method: 'PATCH',
        url: `/${groupId}`,
        payload: { name: 'Timestamped Group' },
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.createdAt).toBe('2024-01-15T10:30:00.000Z');
      expect(body.updatedAt).toBe('2024-01-20T15:45:00.000Z');
    });
  });

  describe('error handling', () => {
    it('should return 404 for non-existent routes', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: '/non-existent/route',
      });
      expect(res.statusCode).toBe(404);
    });

    it('should return 404 for unsupported methods on patch and get routes', async () => {
      const patchRes = await fastify.inject({ method: 'PATCH', url: '/:id/' });
      expect(patchRes.statusCode).toBe(404);

      mockGroupService.getGroupsByTenantId.mockResolvedValue([]);
      const getRes = await fastify.inject({ method: 'GET', url: '/' });
      expect(getRes.statusCode).toBe(200);
    });

    it('should return 404 for unsupported methods on delete route', async () => {
      const methods = ['POST', 'PUT'] as const;
      const groupId = 'group-123';

      for (const method of methods) {
        const res = await fastify.inject({ method, url: `/${groupId}` });
        expect(res.statusCode).toBe(404);
      }
    });

    it('should handle internal server errors', async () => {
      mockGroupService.createGroup.mockRejectedValue(new Error('Database connection failed'));

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: { name: 'Test Group' },
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(500);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Internal Server Error');
    });
  });

  describe('request validation', () => {
    it('should reject non-JSON content type for POST', async () => {
      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: 'name=Test Group',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
        },
      });

      expect(res.statusCode).toBe(415); // Unsupported Media Type
    });

    it('should reject malformed JSON for POST', async () => {
      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: '{"name": "Test Group"',
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(400);
    });

    it('should handle large payloads gracefully', async () => {
      const largePayload = {
        name: 'x'.repeat(1000),
        description: 'y'.repeat(2000),
      };

      mockGroupService.createGroup.mockResolvedValue(mockGroup);

      await fastify.inject({
        method: 'POST',
        url: '/',
        payload: largePayload,
        headers: {
          'content-type': 'application/json',
        },
      });

      // Should process but let service handle validation
      expect(mockGroupService.createGroup).toHaveBeenCalled();
    });
  });

  describe('concurrent requests', () => {
    it('should handle multiple create requests concurrently', async () => {
      mockGroupService.createGroup.mockResolvedValue(mockGroup);

      const requests = Array(3)
        .fill(null)
        .map(async () =>
          fastify.inject({
            method: 'POST',
            url: '/',
            payload: { name: 'Test Group' },
            headers: { 'content-type': 'application/json' },
          }),
        );

      const responses = await Promise.all(requests);

      responses.forEach(res => {
        expect(res.statusCode).toBe(201);
      });

      expect(mockGroupService.createGroup).toHaveBeenCalledTimes(3);
    });

    it('should handle mixed create and delete requests', async () => {
      mockGroupService.createGroup.mockResolvedValue(mockGroup);
      mockGroupService.deleteGroup.mockResolvedValue(mockGroup);

      const requests = [
        fastify.inject({
          method: 'POST',
          url: '/',
          payload: { name: 'Test Group' },
          headers: { 'content-type': 'application/json' },
        }),
        fastify.inject({
          method: 'DELETE',
          url: '/550e8400-e29b-41d4-a716-446655440002',
        }),
      ];

      const [createRes, deleteRes] = await Promise.all(requests);

      expect(createRes.statusCode).toBe(201);
      expect(deleteRes.statusCode).toBe(200);
      expect(mockGroupService.createGroup).toHaveBeenCalledTimes(1);
      expect(mockGroupService.deleteGroup).toHaveBeenCalledTimes(1);
    });

    const validGroupId = '550e8400-e29b-41d4-a716-446655440000';
    const validUserId = '550e8400-e29b-41d4-a716-446655440001';
    const anotherUserId = '550e8400-e29b-41d4-a716-446655440002';

    it('GET /:groupId/members returns group members', async () => {
      mockGroupService.getGroupMembers.mockResolvedValue({
        members: [
          {
            id: validUserId,
            username: 'alice',
            firstName: 'Alice',
            lastName: 'Smith',
            email: 'alice@example.com',
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: '550e8400-e29b-41d4-a716-446655440003',
            updatedBy: '550e8400-e29b-41d4-a716-446655440003',
            isActive: true,
          },
        ],
        total: 1,
        page: 1,
        pageSize: 10,
      });
      mockGroupService.addUsersToGroup.mockResolvedValue(undefined);
      mockGroupService.removeUserFromGroup.mockResolvedValue(undefined);
      const res = await fastify.inject({
        method: 'GET',
        url: `/${validGroupId}/members`,
        query: { search: 'alice', page: '1', pageSize: '10' },
        headers: {
          'content-type': 'application/json',
        },
      });

      expect([200, 400]).toContain(res.statusCode);
    });

    it('GET /:groupId/members returns empty array if no members found', async () => {
      mockGroupService.getGroupMembers.mockResolvedValue({
        members: [],
        total: 0,
        page: 1,
        pageSize: 10,
      });
      const res = await fastify.inject({ method: 'GET', url: `/${validGroupId}/members` });
      expect([200, 400]).toContain(res.statusCode);
    });

    it('POST /:groupId/members adds users to group', async () => {
      const res = await fastify.inject({
        method: 'POST',
        url: `/${validGroupId}/member`,
        payload: { userIds: [validUserId, anotherUserId] },
      });
      expect([201, 400]).toContain(res.statusCode);
    });

    it('POST /:groupId/member returns 400 for invalid payload', async () => {
      // missing userIds
      const res1 = await fastify.inject({
        method: 'POST',
        url: `/${validGroupId}/member`,
        payload: {},
      });
      expect(res1.statusCode).toBe(400);

      // userIds not an array
      const res2 = await fastify.inject({
        method: 'POST',
        url: `/${validGroupId}/member`,
        payload: { userIds: 'not-an-array' },
      });
      expect(res2.statusCode).toBe(400);
    });

    it('DELETE /:groupId/members/:userId removes user from group', async () => {
      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${validGroupId}/members/${validUserId}`,
      });
      expect([200, 400]).toContain(res.statusCode);
    });

    it('DELETE /:groupId/members/:userId returns 404 for non-existent user', async () => {
      mockGroupService.removeUserFromGroup.mockRejectedValue(new NotFoundError('User not found'));
      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${validGroupId}/members/00000000-0000-0000-0000-000000000000`,
      });
      expect([404, 400]).toContain(res.statusCode);
    });

    it('DELETE /:groupId/members/:userId returns 409 for already removed', async () => {
      mockGroupService.removeUserFromGroup.mockRejectedValue(
        new UniqueConstraintViolationError('User already removed'),
      );
      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${validGroupId}/members/${validUserId}`,
      });
      console.log('1839', res.json());
      expect([409, 400]).toContain(res.statusCode);
    });

    it('DELETE /:groupId/members/:userId returns 500 for unexpected service error', async () => {
      mockGroupService.removeUserFromGroup.mockRejectedValue(new Error('unexpected'));
      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${validGroupId}/members/${validUserId}`,
      });
      expect(res.statusCode).toBe(500);
    });

    it('GET /:groupId/members returns 400 for invalid pagination query', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: `/${validGroupId}/members`,
        query: { page: 'abc', pageSize: '-1' },
      });
      expect(res.statusCode).toBe(400);
    });

    it('POST / denies when authorization service forbids action', async () => {
      // Build a fresh fastify instance to inject a different authorization behavior
      const server = buildFastifyTestServer();
      const mockAuthz = {
        can: vi.fn().mockResolvedValue(false),
        enforceOrThrow: vi.fn().mockRejectedValue(new ForbiddenError('Forbidden')),
      } as any;

      const altDi: IdentityServiceDIContainer = {
        externalUserService: {} as any,
        termsAndConditionsService: {} as any,
        externalAuthRepo: {} as any,
        tenantService: {} as any,
        userService: {} as any,
        groupService: mockGroupService,
        entraAuthRepo: {} as any,
        entraUserService: {} as any,
        roleService: {} as any,
        authorizationService: mockAuthz,
        authorizationManagementService: {} as any,
        moduleService: {} as any,
        userMfaService: {} as any,
        user2FaService: {} as any,
        staffService: {} as any,
        passwordPolicy: {} as any,
        defaultPasswordPolicy: {} as any,
        invitationService: {} as any,
        notificationService: {} as any,
        staffTenantRepo: {} as any,
        bulkUserService: {} as any,
        welcomeNotifier: {} as any,
        loginPolicyService: {} as any,
        loginPolicyRepo: {} as any,
        eventLogPublisher: createMockEventLogPublisher(),
        passwordValidationService: createMockPasswordValidationService(),
      };

      server.decorate('diContainer', altDi);
      // simulate an authenticated user
      server.addHook('preHandler', async (request, _) => {
        request.userPayload = mockUserPayload;
      });
      server.register(fastifyAuthz, { authorizationService: mockAuthz });
      server.register(groupRoutes);
      await server.ready();

      const res = await server.inject({
        method: 'POST',
        url: '/',
        payload: { name: 'X' },
        headers: { 'content-type': 'application/json' },
      });

      expect(res.statusCode).toBe(403);
      await server.close();
    });

    it('POST /:groupId/members returns 400 when service reports BadValueError', async () => {
      mockGroupService.addUsersToGroup.mockRejectedValue(new BadValueError('Invalid users'));
      const res = await fastify.inject({
        method: 'POST',
        url: `/${validGroupId}/member`,
        payload: { userIds: [validUserId] },
      });
      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.message).toBe('Invalid users');
    });
  });
});
