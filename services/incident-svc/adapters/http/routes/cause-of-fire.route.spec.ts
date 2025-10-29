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
import type { CauseOfFireAttributes } from '@domain/entities';
import { CauseOfFire } from '@domain/entities';
import { transformCauseOfFireToDTO } from '@app/dtos';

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

  const createMockCauseOfFire = (
    causeOfFireAttributes: CauseOfFireAttributes,
    id: UUID,
  ): CauseOfFire => {
    return new CauseOfFire(causeOfFireAttributes, {
      id,
      createdBy: user1Id,
      updatedBy: user1Id,
    });
  };

  const sampleCauseOfFireListResponse = [
    createMockCauseOfFire(
      {
        value: 'Lightning',
        tenantId: tenant1Id,
        description: 'Fire caused by lightning strike',
        active: true,
      },
      new UUID('550e8400-e29b-41d4-a716-446655440002'),
    ),
    createMockCauseOfFire(
      {
        value: 'Arson',
        tenantId: tenant1Id,
        description: 'Intentionally set fire',
        active: true,
      },
      new UUID('550e8400-e29b-41d4-a716-446655440003'),
    ),
    createMockCauseOfFire(
      {
        value: 'Equipment',
        tenantId: tenant1Id,
        active: true,
      },
      new UUID('550e8400-e29b-41d4-a716-446655440004'),
    ),
  ];

  const expectedSerializedResponse = sampleCauseOfFireListResponse.map(transformCauseOfFireToDTO);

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
      expect(responseBody).toHaveLength(3);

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
      mockCauseOfFireService.getCauseOfFires.mockResolvedValue([]);

      const response = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual([]);

      expect(mockCauseOfFireService.getCauseOfFires).toHaveBeenCalledWith(
        tenant1Id,
        expect.any(Object),
      );
    });

    it('should return only active cause of fires', async () => {
      const activeCauseOfFiresResponse = [
        createMockCauseOfFire(
          {
            value: 'Active Cause',
            tenantId: tenant1Id,
            description: 'This is active',
            active: true,
          },
          new UUID('550e8400-e29b-41d4-a716-446655440005'),
        ),
      ];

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
      expect(responseBody).toHaveLength(1);
      expect(responseBody[0].attributes.active).toBe(true);
    });

    it('should handle cause of fires with null descriptions', async () => {
      const responseWithNulls = [
        createMockCauseOfFire(
          {
            value: 'Cause With Description',
            tenantId: tenant1Id,
            description: 'This has a description',
            active: true,
          },
          new UUID('550e8400-e29b-41d4-a716-446655440006'),
        ),
        createMockCauseOfFire(
          {
            value: 'Cause Without Description',
            tenantId: tenant1Id,
            active: true,
          },
          new UUID('550e8400-e29b-41d4-a716-446655440007'),
        ),
      ];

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
      expect(responseBody).toHaveLength(2);
      expect(responseBody[0].attributes.description).toBe('This has a description');
      expect(responseBody[1].attributes.description).toBeUndefined();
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

      mockCauseOfFireService.getCauseOfFires.mockResolvedValue([]);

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
      const validResponse = [
        createMockCauseOfFire(
          {
            value: 'Test Cause',
            tenantId: tenant1Id,
            description: 'Test Description',
            active: true,
          },
          new UUID('550e8400-e29b-41d4-a716-446655440010'),
        ),
      ];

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
      expect(Array.isArray(responseBody)).toBe(true);

      const [causeOfFire] = responseBody;
      expect(causeOfFire).toHaveProperty('id');
      expect(causeOfFire).toHaveProperty('attributes');
      expect(causeOfFire.attributes).toHaveProperty('value');
      expect(causeOfFire.attributes).toHaveProperty('description');
      expect(causeOfFire.attributes).toHaveProperty('active');
    });

    it('should handle different tenant IDs correctly', async () => {
      const tenant2Id = new UUID('67498291-cd19-4d59-a9a9-826c467812e0');

      const tenant1Response = [
        createMockCauseOfFire(
          {
            tenantId: tenant1Id,
            value: 'Tenant 1 Cause',
            description: 'For tenant 1',
            active: true,
          },
          new UUID('550e8400-e29b-41d4-a716-446655440011'),
        ),
      ];

      mockCauseOfFireService.getCauseOfFires.mockResolvedValue(tenant1Response);

      const response1 = await fastify.inject({
        method: 'GET',
        url: '/cause-of-fires',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response1.statusCode).toBe(200);

      const tenant2Response = [
        createMockCauseOfFire(
          {
            tenantId: tenant2Id,
            value: 'Tenant 2 Cause',
            description: 'For tenant 2',
            active: true,
          },
          new UUID('550e8400-e29b-41d4-a716-446655440012'),
        ),
      ];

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

      expect(body1[0].attributes.value).toBe('Tenant 1 Cause');
      expect(body2[0].attributes.value).toBe('Tenant 2 Cause');
    });

    it('should include Content-Type header in response', async () => {
      mockCauseOfFireService.getCauseOfFires.mockResolvedValue([]);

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
      mockCauseOfFireService.getCauseOfFires.mockResolvedValue([]);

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
