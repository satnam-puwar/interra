import type { ICauseOfFireService } from '@domain/interfaces';
import type { IAuthorizationService } from '@intterra/authz';
import { fastifyAuthn, fastifyAuthz } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IncidentServiceDIContainer } from '../../../di';
import { buildFastifyTestServer } from '../tests/server-factory';
import causeOfFireRoutes from './cause-of-fire.route';

const jwtSecret = 'test-secret-key-for-testing-purposes-only';

function generateAuthToken(userId: UUID, tenantId: UUID): string {
  return jwt.sign(
    {
      sessionId: 'test-session',
      userId: userId.attributes.value,
      tenantId: tenantId.attributes.value,
      externalAuthUserId: crypto.randomUUID(),
      iat: Math.floor(Date.now() / 1000),
      roles: ['administrator'],
    },
    jwtSecret,
  );
}

describe('cause-of-fire routes', () => {
  let fastify: FastifyInstance;
  let mockCauseOfFireService: MockedObject<ICauseOfFireService>;

  const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
  const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

  const sampleCauseOfFireListResponse = {
    causeOfFires: [
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440002'),
        value: 'Lightning',
        description: 'Fire caused by lightning strike',
        active: true,
      },
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440003'),
        value: 'Arson',
        description: 'Intentionally set fire',
        active: true,
      },
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440004'),
        value: 'Equipment',
        description: null,
        active: true,
      },
    ],
  };

  const expectedSerializedResponse = {
    causeOfFires: [
      {
        id: '550e8400-e29b-41d4-a716-446655440002',
        value: 'Lightning',
        description: 'Fire caused by lightning strike',
        active: true,
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440003',
        value: 'Arson',
        description: 'Intentionally set fire',
        active: true,
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440004',
        value: 'Equipment',
        description: null,
        active: true,
      },
    ],
  };

  beforeEach(async () => {
    process.env.JWT_SECRET = jwtSecret;

    const mockAuthorizationService: IAuthorizationService = {
      can: vi.fn().mockResolvedValue(true),
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    };

    mockCauseOfFireService = {
      getCauseOfFires: vi.fn(),
    };

    const mockDiContainer: Partial<IncidentServiceDIContainer> = {
      authorizationService: mockAuthorizationService,
      causeOfFireService: mockCauseOfFireService,
    };

    fastify = buildFastifyTestServer();

    fastify.register(fastifyAuthn, {
      ignoreRoute: (request: any) => {
        return request.url.startsWith('/docs');
      },
      validateToken: () => true,
    });

    fastify.register(fastifyAuthz, {
      authorizationService: mockAuthorizationService,
    });

    fastify.decorate('diContainer', mockDiContainer as IncidentServiceDIContainer);

    fastify.register(causeOfFireRoutes, { prefix: '/cause-of-fires' });

    await fastify.ready();
  });

  describe('GET /cause-of-fires', () => {
    it('should return list of cause of fires successfully', async () => {
      mockCauseOfFireService.getCauseOfFires.mockResolvedValue(sampleCauseOfFireListResponse);
      const token = generateAuthToken(user1Id, tenant1Id);

      const response = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual(expectedSerializedResponse);
      expect(responseBody.causeOfFires).toHaveLength(3);
      expect(responseBody.causeOfFires[0]).toEqual({
        id: '550e8400-e29b-41d4-a716-446655440002',
        value: 'Lightning',
        description: 'Fire caused by lightning strike',
        active: true,
      });

      const [[tenantArg, principalArg]] = mockCauseOfFireService.getCauseOfFires.mock.calls;
      expect(tenantArg).toEqual(tenant1Id);
      expect(principalArg).toEqual(
        expect.objectContaining({
          authenticated: true,
          userId: user1Id,
          tenantId: tenant1Id,
        }),
      );
      expect(mockCauseOfFireService.getCauseOfFires).toHaveBeenCalledTimes(1);
    });

    it('should return empty list when no cause of fires exist', async () => {
      const emptyResponse = { causeOfFires: [] };
      mockCauseOfFireService.getCauseOfFires.mockResolvedValue(emptyResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual(emptyResponse);
      expect(responseBody.causeOfFires).toHaveLength(0);

      expect(mockCauseOfFireService.getCauseOfFires).toHaveBeenCalledWith(
        tenant1Id,
        expect.any(Object),
      );
    });

    it('should return only active cause of fires', async () => {
      const activeCauseOfFiresResponse = {
        causeOfFires: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440005'),
            value: 'Active Cause',
            description: 'This is active',
            active: true,
          },
        ],
      };

      mockCauseOfFireService.getCauseOfFires.mockResolvedValue(activeCauseOfFiresResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.causeOfFires).toHaveLength(1);
      expect(responseBody.causeOfFires[0].active).toBe(true);
    });

    it('should handle cause of fires with null descriptions', async () => {
      const responseWithNulls = {
        causeOfFires: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440006'),
            value: 'Cause With Description',
            description: 'This has a description',
            active: true,
          },
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440007'),
            value: 'Cause Without Description',
            description: null,
            active: true,
          },
        ],
      };

      mockCauseOfFireService.getCauseOfFires.mockResolvedValue(responseWithNulls);

      const response = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.causeOfFires).toHaveLength(2);
      expect(responseBody.causeOfFires[0].description).toBe('This has a description');
      expect(responseBody.causeOfFires[1].description).toBeNull();
    });

    it('should handle cause of fires with special characters', async () => {
      const responseWithSpecialChars = {
        causeOfFires: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440008'),
            value: 'Cause with "quotes" & <tags>',
            description: 'Special chars: @#$%^&*()_+{}|:"<>?',
            active: true,
          },
        ],
      };

      mockCauseOfFireService.getCauseOfFires.mockResolvedValue(responseWithSpecialChars);

      const response = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.causeOfFires[0].value).toBe('Cause with "quotes" & <tags>');
      expect(responseBody.causeOfFires[0].description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should handle large number of cause of fires', async () => {
      const manyCauseOfFires = Array(50)
        .fill(null)
        .map((_, index) => ({
          id: new UUID(`550e8400-e29b-41d4-a716-44665544${index.toString().padStart(4, '0')}`),
          value: `Cause ${index + 1}`,
          description: `Description ${index + 1}`,
          active: true,
        }));

      const largeResponse = { causeOfFires: manyCauseOfFires };
      mockCauseOfFireService.getCauseOfFires.mockResolvedValue(largeResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.causeOfFires).toHaveLength(50);
      expect(responseBody.causeOfFires[0].value).toBe('Cause 1');
      expect(responseBody.causeOfFires[49].value).toBe('Cause 50');
    });

    it('should return 401 when no authorization header provided', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
      });

      expect(response.statusCode).toBe(401);
      expect(mockCauseOfFireService.getCauseOfFires).not.toHaveBeenCalled();
    });

    it('should return 401 when invalid authorization token provided', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: 'Bearer invalid-token',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(mockCauseOfFireService.getCauseOfFires).not.toHaveBeenCalled();
    });

    it('should return error when user lacks required permissions', async () => {
      mockCauseOfFireService.getCauseOfFires.mockRejectedValue(
        new Error('Insufficient permissions'),
      );

      const response = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockCauseOfFireService.getCauseOfFires).toHaveBeenCalled();
    });

    it('should return 500 when service throws unexpected error', async () => {
      mockCauseOfFireService.getCauseOfFires.mockRejectedValue(new Error('Database error'));

      const response = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockCauseOfFireService.getCauseOfFires).toHaveBeenCalled();
    });

    it('should pass correct principal to service', async () => {
      const customUserId = new UUID('550e8400-e29b-41d4-a716-446655440009');
      const customTenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812df');

      mockCauseOfFireService.getCauseOfFires.mockResolvedValue({ causeOfFires: [] });

      const response = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(customUserId, customTenantId)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const [[tenantIdArg, principalArg]] = mockCauseOfFireService.getCauseOfFires.mock.calls;
      expect(tenantIdArg).toEqual(customTenantId);
      expect(principalArg).toEqual(
        expect.objectContaining({
          userId: customUserId,
          tenantId: customTenantId,
        }),
      );
    });

    it('should validate response schema', async () => {
      const validResponse = {
        causeOfFires: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440010'),
            value: 'Test Cause',
            description: 'Test Description',
            active: true,
          },
        ],
      };

      mockCauseOfFireService.getCauseOfFires.mockResolvedValue(validResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toHaveProperty('causeOfFires');
      expect(Array.isArray(responseBody.causeOfFires)).toBe(true);

      const [causeOfFire] = responseBody.causeOfFires;
      expect(causeOfFire).toHaveProperty('id');
      expect(causeOfFire).toHaveProperty('value');
      expect(causeOfFire).toHaveProperty('description');
      expect(causeOfFire).toHaveProperty('active');
    });

    it('should handle different tenant IDs correctly', async () => {
      const tenant2Id = new UUID('67498291-cd19-4d59-a9a9-826c467812e0');

      const tenant1Response = {
        causeOfFires: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440011'),
            value: 'Tenant 1 Cause',
            description: 'For tenant 1',
            active: true,
          },
        ],
      };

      mockCauseOfFireService.getCauseOfFires.mockResolvedValue(tenant1Response);

      const response1 = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response1.statusCode).toBe(200);

      const tenant2Response = {
        causeOfFires: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440012'),
            value: 'Tenant 2 Cause',
            description: 'For tenant 2',
            active: true,
          },
        ],
      };

      mockCauseOfFireService.getCauseOfFires.mockResolvedValue(tenant2Response);

      const response2 = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant2Id)}`,
        },
      });

      expect(response2.statusCode).toBe(200);

      const body1 = JSON.parse(response1.body);
      const body2 = JSON.parse(response2.body);

      expect(body1.causeOfFires[0].value).toBe('Tenant 1 Cause');
      expect(body2.causeOfFires[0].value).toBe('Tenant 2 Cause');
    });

    it('should include Content-Type header in response', async () => {
      mockCauseOfFireService.getCauseOfFires.mockResolvedValue({ causeOfFires: [] });

      const response = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('application/json');
    });

    it('should call service method exactly once per request', async () => {
      mockCauseOfFireService.getCauseOfFires.mockResolvedValue({ causeOfFires: [] });

      await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(mockCauseOfFireService.getCauseOfFires).toHaveBeenCalledTimes(1);
    });
  });
});
