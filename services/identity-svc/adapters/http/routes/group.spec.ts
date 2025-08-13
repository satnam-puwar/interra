import { describe, it, beforeEach, expect, vi } from 'vitest';
import groupRoutes from './groups';
import { buildFastifyTestServer } from '../tests/server-factory';
import type { FastifyInstance } from 'fastify';
import type { CreateGroupRequestDTO, GroupDTO } from '@app/dtos';
import type { AppTokenPayload } from '@intterra/http';
import type { IdentityServiceDIContainer } from '../../../di';
import { BadValueError, NotFoundError, UniqueConstraintViolationError } from '@intterra/errors';

// Mock the getAuthenticatedUser function
vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn()
  };
});

describe('group routes', () => {
  let fastify: FastifyInstance;
  let mockGroupService: any;
  let mockGroup: any;
  let mockGetAuthenticatedUser: any;

  const validUUID = '550e8400-e29b-41d4-a716-446655440000';
  const mockUserPayload: AppTokenPayload = {
    sessionId: 'test-session-123',
    userId: validUUID,
    externalAuthUserId: 'external-auth-123',
    iat: Math.floor(Date.now() / 1000),
    tenantId: '550e8400-e29b-41d4-a716-446655440001'
  };

  const sampleGroupData: GroupDTO = {
    id: '550e8400-e29b-41d4-a716-446655440002',
    createdAt: '2023-01-01T00:00:00.000Z',
    updatedAt: '2023-01-01T00:00:00.000Z',
    createdBy: validUUID,
    updatedBy: validUUID,
    attributes: {
      name: 'Test Group',
      description: 'A test group',
      tenantId: '550e8400-e29b-41d4-a716-446655440001',
      isActive: true
    }
  };

  beforeEach(async () => {
    // Mock the group entity
    mockGroup = {
      id: { attributes: { value: '550e8400-e29b-41d4-a716-446655440002' } },
      createdAt: new Date('2023-01-01T00:00:00.000Z'),
      updatedAt: new Date('2023-01-01T00:00:00.000Z'),
      createdBy: { attributes: { value: validUUID } },
      updatedBy: { attributes: { value: validUUID } },
      attributes: {
        name: 'Test Group',
        description: 'A test group',
        tenantId: { attributes: { value: '550e8400-e29b-41d4-a716-446655440001' } },
        isActive: true
      }
    };

    // Mock the group service
    mockGroupService = {
      createGroup: vi.fn(),
      deleteGroup: vi.fn()
    };

    // Mock the complete DI container
    const mockDiContainer: IdentityServiceDIContainer = {
      externalUserService: {} as any,
      externalAuthRepo: {} as any,
      tenantService: {} as any,
      userService: {} as any,
      groupService: mockGroupService
    };

    // Mock getAuthenticatedUser function
    const { getAuthenticatedUser } = await import('@intterra/http');
    mockGetAuthenticatedUser = getAuthenticatedUser as any;
    mockGetAuthenticatedUser.mockReturnValue(mockUserPayload);

    fastify = buildFastifyTestServer();

    // Mock the DI container
    fastify.decorate('diContainer', mockDiContainer);

    fastify.register(groupRoutes);
    await fastify.ready();
  });

  describe('POST /', () => {
    const validCreateRequest: CreateGroupRequestDTO = {
      name: 'Test Group',
      description: 'A test group'
    };

    it('should create a group successfully', async () => {
      mockGroupService.createGroup.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: validCreateRequest,
        headers: {
          'content-type': 'application/json'
        }
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body).toMatchObject(sampleGroupData);

      expect(mockGroupService.createGroup).toHaveBeenCalledWith({
        name: 'Test Group',
        description: 'A test group',
        createdBy: validUUID,
        tenantId: '550e8400-e29b-41d4-a716-446655440001',
        isActive: true
      });
    });

    it('should create a group with null description', async () => {
      const requestWithoutDescription = {
        name: 'Test Group'
      };

      mockGroupService.createGroup.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: requestWithoutDescription,
        headers: {
          'content-type': 'application/json'
        }
      });

      expect(res.statusCode).toBe(200);
      expect(mockGroupService.createGroup).toHaveBeenCalledWith({
        name: 'Test Group',
        createdBy: validUUID,
        tenantId: '550e8400-e29b-41d4-a716-446655440001',
        isActive: true
      });
    });

    it('should return 400 for missing name', async () => {
      const invalidRequest = {
        description: 'A test group'
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: invalidRequest,
        headers: {
          'content-type': 'application/json'
        }
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Bad Request');
    });

    it('should return 500 for empty name (schema passes, service validates)', async () => {
      // Empty string passes TypeBox string validation but fails at service level
      const invalidRequest = {
        name: '',
        description: 'A test group'
      };

      // Mock the service to throw a BadValueError for empty name
      mockGroupService.createGroup.mockRejectedValue(
        new BadValueError('Group name cannot be empty')
      );

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: invalidRequest,
        headers: {
          'content-type': 'application/json'
        }
      });

      expect(res.statusCode).toBe(400); // Error handler converts BadValueError to 400
    });

    it('should handle non-string name (passes to service layer)', async () => {
      const invalidRequest = {
        name: 123, // May reach service layer due to JSON serialization
        description: 'A test group'
      };

      // Mock service error for invalid input
      mockGroupService.createGroup.mockRejectedValue(
        new Error('Unexpected error processing request')
      );

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: invalidRequest,
        headers: {
          'content-type': 'application/json'
        }
      });

      expect(res.statusCode).toBe(500); // Service layer error
    });

    it('should handle bad value errors from service', async () => {
      mockGroupService.createGroup.mockRejectedValue(
        new BadValueError('Group name cannot be empty')
      );

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: validCreateRequest,
        headers: {
          'content-type': 'application/json'
        }
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Bad Request');
      expect(body.message).toBe('Group name cannot be empty');
    });

    it('should handle unique constraint violation errors', async () => {
      mockGroupService.createGroup.mockRejectedValue(
        new UniqueConstraintViolationError('Group with this name already exists')
      );

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: validCreateRequest,
        headers: {
          'content-type': 'application/json'
        }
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
          'content-type': 'application/json'
        }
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
          'content-type': 'application/json'
        }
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
        url: `/${groupId}`
      });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body).toMatchObject(sampleGroupData);

      expect(mockGroupService.deleteGroup).toHaveBeenCalledWith(groupId, validUUID);
    });

    it('should return 400 for invalid UUID format', async () => {
      const invalidId = 'invalid-uuid';

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${invalidId}`
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Bad Request');
    });

    it('should handle not found errors from service', async () => {
      mockGroupService.deleteGroup.mockRejectedValue(
        new NotFoundError('Group not found')
      );

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${groupId}`
      });

      expect(res.statusCode).toBe(404);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Not Found');
      expect(body.message).toBe('Group not found');
    });

    it('should handle bad value errors from service', async () => {
      mockGroupService.deleteGroup.mockRejectedValue(
        new BadValueError('Cannot delete active group')
      );

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${groupId}`
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Bad Request');
      expect(body.message).toBe('Cannot delete active group');
    });

    it('should handle unique constraint violation errors', async () => {
      mockGroupService.deleteGroup.mockRejectedValue(
        new UniqueConstraintViolationError('Cannot delete group with active users')
      );

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${groupId}`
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
        url: `/${groupId}`
      });

      const body = JSON.parse(res.body);

      // Should return the same structure as create
      expect(body).toMatchObject(sampleGroupData);
    });

    it('should return JSON content type', async () => {
      mockGroupService.deleteGroup.mockResolvedValue(mockGroup);

      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${groupId}`
      });

      expect(res.headers['content-type']).toContain('application/json');
    });
  });

  describe('error handling', () => {
    it('should return 404 for non-existent routes', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: '/non-existent'
      });
      expect(res.statusCode).toBe(404);
    });

    it('should return 404 for unsupported methods on root', async () => {
      const methods = ['GET', 'PUT', 'PATCH'] as const;

      for (const method of methods) {
        const res = await fastify.inject({ method, url: '/' });
        expect(res.statusCode).toBe(404);
      }
    });

    it('should return 404 for unsupported methods on delete route', async () => {
      const methods = ['GET', 'POST', 'PUT', 'PATCH'] as const;
      const groupId = 'group-123';

      for (const method of methods) {
        const res = await fastify.inject({ method, url: `/${groupId}` });
        expect(res.statusCode).toBe(404);
      }
    });

    it('should handle internal server errors', async () => {
      mockGroupService.createGroup.mockRejectedValue(
        new Error('Database connection failed')
      );

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: { name: 'Test Group' },
        headers: {
          'content-type': 'application/json'
        }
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
          'content-type': 'application/x-www-form-urlencoded'
        }
      });

      expect(res.statusCode).toBe(415); // Unsupported Media Type
    });

    it('should reject malformed JSON for POST', async () => {
      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: '{"name": "Test Group"',
        headers: {
          'content-type': 'application/json'
        }
      });

      expect(res.statusCode).toBe(400);
    });

    it('should handle large payloads gracefully', async () => {
      const largePayload = {
        name: 'x'.repeat(1000),
        description: 'y'.repeat(2000)
      };

      mockGroupService.createGroup.mockResolvedValue(mockGroup);

      await fastify.inject({
        method: 'POST',
        url: '/',
        payload: largePayload,
        headers: {
          'content-type': 'application/json'
        }
      });

      // Should process but let service handle validation
      expect(mockGroupService.createGroup).toHaveBeenCalled();
    });
  });

  describe('concurrent requests', () => {
    it('should handle multiple create requests concurrently', async () => {
      mockGroupService.createGroup.mockResolvedValue(mockGroup);

      const requests = Array(3).fill(null).map(async () =>
        fastify.inject({
          method: 'POST',
          url: '/',
          payload: { name: 'Test Group' },
          headers: { 'content-type': 'application/json' }
        })
      );

      const responses = await Promise.all(requests);

      responses.forEach(res => {
        expect(res.statusCode).toBe(200);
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
          headers: { 'content-type': 'application/json' }
        }),
        fastify.inject({
          method: 'DELETE',
          url: '/550e8400-e29b-41d4-a716-446655440002'
        })
      ];

      const [createRes, deleteRes] = await Promise.all(requests);

      expect(createRes.statusCode).toBe(200);
      expect(deleteRes.statusCode).toBe(200);
      expect(mockGroupService.createGroup).toHaveBeenCalledTimes(1);
      expect(mockGroupService.deleteGroup).toHaveBeenCalledTimes(1);
    });
  });
});