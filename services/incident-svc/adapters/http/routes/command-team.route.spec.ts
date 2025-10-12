import type { ICommandTeamService } from '@domain/interfaces';
import type { IAuthorizationService } from '@intterra/authz';
import { fastifyAuthn, fastifyAuthz } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IncidentServiceDIContainer } from '../../../di';
import { buildFastifyTestServer } from '../tests/server-factory';
import commandTeamRoutes from './command-team.route';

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

describe('command team routes', () => {
  let fastify: FastifyInstance;
  let mockCommandTeamService: MockedObject<ICommandTeamService>;

  const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
  const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

  const sampleCommandTeamListResponse = {
    commandTeams: [
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440002'),
        name: 'Alpha Team',
        description: 'First response team',
      },
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440003'),
        name: 'Bravo Team',
        description: 'Secondary response team',
      },
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440004'),
        name: 'Charlie Team',
        description: null,
      },
    ],
  };

  const expectedSerializedResponse = {
    commandTeams: [
      {
        id: '550e8400-e29b-41d4-a716-446655440002',
        name: 'Alpha Team',
        description: 'First response team',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440003',
        name: 'Bravo Team',
        description: 'Secondary response team',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440004',
        name: 'Charlie Team',
        description: null,
      },
    ],
  };

  beforeEach(async () => {
    process.env.JWT_SECRET = jwtSecret;

    const mockAuthorizationService: IAuthorizationService = {
      can: vi.fn().mockResolvedValue(true),
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    };

    mockCommandTeamService = {
      getCommandTeams: vi.fn(),
    };

    const mockDiContainer: Partial<IncidentServiceDIContainer> = {
      authorizationService: mockAuthorizationService,
      commandTeamService: mockCommandTeamService,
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

    fastify.register(commandTeamRoutes, { prefix: '/command-teams' });

    await fastify.ready();
  });

  describe('GET /command-teams', () => {
    it('should return list of command teams successfully', async () => {
      mockCommandTeamService.getCommandTeams.mockResolvedValue(sampleCommandTeamListResponse);
      const token = generateAuthToken(user1Id, tenant1Id);

      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual(expectedSerializedResponse);
      expect(responseBody.commandTeams).toHaveLength(3);
      expect(responseBody.commandTeams[0]).toEqual({
        id: '550e8400-e29b-41d4-a716-446655440002',
        name: 'Alpha Team',
        description: 'First response team',
      });

      const [[tenantIdArg, principalArg]] = mockCommandTeamService.getCommandTeams.mock.calls;
      expect(tenantIdArg).toEqual(tenant1Id);
      expect(principalArg).toEqual(
        expect.objectContaining({
          authenticated: true,
          userId: user1Id,
          tenantId: tenant1Id,
        }),
      );
      expect(mockCommandTeamService.getCommandTeams).toHaveBeenCalledTimes(1);
    });

    it('should return empty list when no command teams exist', async () => {
      const emptyResponse = { commandTeams: [] };
      mockCommandTeamService.getCommandTeams.mockResolvedValue(emptyResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual(emptyResponse);
      expect(responseBody.commandTeams).toHaveLength(0);

      expect(mockCommandTeamService.getCommandTeams).toHaveBeenCalledWith(
        tenant1Id,
        expect.any(Object),
      );
    });

    it('should handle command teams with null descriptions', async () => {
      const responseWithNulls = {
        commandTeams: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440005'),
            name: 'Team With Description',
            description: 'This has a description',
          },
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440006'),
            name: 'Team Without Description',
            description: null,
          },
        ],
      };

      mockCommandTeamService.getCommandTeams.mockResolvedValue(responseWithNulls);

      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.commandTeams).toHaveLength(2);
      expect(responseBody.commandTeams[0].description).toBe('This has a description');
      expect(responseBody.commandTeams[1].description).toBeNull();
    });

    it('should handle command teams with special characters', async () => {
      const responseWithSpecialChars = {
        commandTeams: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440007'),
            name: 'Team with "quotes" & <tags>',
            description: 'Special chars: @#$%^&*()_+{}|:"<>?',
          },
        ],
      };

      mockCommandTeamService.getCommandTeams.mockResolvedValue(responseWithSpecialChars);

      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.commandTeams[0].name).toBe('Team with "quotes" & <tags>');
      expect(responseBody.commandTeams[0].description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should handle large number of command teams', async () => {
      const manyCommandTeams = Array(50)
        .fill(null)
        .map((_, index) => ({
          id: new UUID(`550e8400-e29b-41d4-a716-44665544${index.toString().padStart(4, '0')}`),
          name: `Team ${index + 1}`,
          description: `Description ${index + 1}`,
        }));

      const largeResponse = { commandTeams: manyCommandTeams };
      mockCommandTeamService.getCommandTeams.mockResolvedValue(largeResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.commandTeams).toHaveLength(50);
      expect(responseBody.commandTeams[0].name).toBe('Team 1');
      expect(responseBody.commandTeams[49].name).toBe('Team 50');
    });

    it('should return 401 when no authorization header provided', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
      });

      expect(response.statusCode).toBe(401);
      expect(mockCommandTeamService.getCommandTeams).not.toHaveBeenCalled();
    });

    it('should return 401 when invalid authorization token provided', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: 'Bearer invalid-token',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(mockCommandTeamService.getCommandTeams).not.toHaveBeenCalled();
    });

    it('should return error when user lacks required permissions', async () => {
      mockCommandTeamService.getCommandTeams.mockRejectedValue(
        new Error('Insufficient permissions'),
      );

      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockCommandTeamService.getCommandTeams).toHaveBeenCalled();
    });

    it('should return 500 when service throws unexpected error', async () => {
      mockCommandTeamService.getCommandTeams.mockRejectedValue(new Error('Database error'));

      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockCommandTeamService.getCommandTeams).toHaveBeenCalled();
    });

    it('should use correct tenant ID from authenticated user', async () => {
      const differentUserId = new UUID('67498291-cd19-4d59-a9a9-826c467812ee');
      const differentTenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812ff');
      const differentToken = generateAuthToken(differentUserId, differentTenantId);

      mockCommandTeamService.getCommandTeams.mockResolvedValue({ commandTeams: [] });

      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: `Bearer ${differentToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockCommandTeamService.getCommandTeams).toHaveBeenCalledWith(
        differentTenantId,
        expect.objectContaining({
          tenantId: differentTenantId,
        }),
      );
    });

    it('should use correct tenant ID from x-tenant-id header', async () => {
      const differentTenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812ff');
      const differentToken = generateAuthToken(user1Id, tenant1Id);

      mockCommandTeamService.getCommandTeams.mockResolvedValue({ commandTeams: [] });

      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: `Bearer ${differentToken}`,
          'x-tenant-id': differentTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockCommandTeamService.getCommandTeams).toHaveBeenCalledWith(
        differentTenantId,
        expect.objectContaining({
          userId: user1Id,
          tenantId: tenant1Id,
        }),
      );
    });

    it('should handle concurrent requests', async () => {
      mockCommandTeamService.getCommandTeams.mockResolvedValue(sampleCommandTeamListResponse);
      const token = generateAuthToken(user1Id, tenant1Id);

      const [response1, response2, response3] = await Promise.all([
        fastify.inject({
          method: 'GET',
          url: '/command-teams',
          headers: { authorization: `Bearer ${token}` },
        }),
        fastify.inject({
          method: 'GET',
          url: '/command-teams',
          headers: { authorization: `Bearer ${token}` },
        }),
        fastify.inject({
          method: 'GET',
          url: '/command-teams',
          headers: { authorization: `Bearer ${token}` },
        }),
      ]);

      expect(response1.statusCode).toBe(200);
      expect(response2.statusCode).toBe(200);
      expect(response3.statusCode).toBe(200);

      const body1 = JSON.parse(response1.body);
      const body2 = JSON.parse(response2.body);
      const body3 = JSON.parse(response3.body);

      expect(body1).toEqual(expectedSerializedResponse);
      expect(body2).toEqual(expectedSerializedResponse);
      expect(body3).toEqual(expectedSerializedResponse);

      expect(mockCommandTeamService.getCommandTeams).toHaveBeenCalledTimes(3);
    });

    it('should return correct Content-Type header', async () => {
      mockCommandTeamService.getCommandTeams.mockResolvedValue(sampleCommandTeamListResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('application/json');
    });

    it('should handle service returning inconsistent data gracefully', async () => {
      const inconsistentResponse = {
        commandTeams: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440008'),
            name: 'Valid Team',
            description: 'Valid description',
          },
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440009'),
          } as any,
        ],
      };

      mockCommandTeamService.getCommandTeams.mockResolvedValue(inconsistentResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
    });

    it('should pass principal object with correct structure to service', async () => {
      mockCommandTeamService.getCommandTeams.mockResolvedValue({ commandTeams: [] });

      await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(mockCommandTeamService.getCommandTeams).toHaveBeenCalledWith(
        tenant1Id,
        expect.objectContaining({
          authenticated: true,
          userId: expect.any(UUID),
          tenantId: expect.any(UUID),
        }),
      );

      const [[tenantIdArg, principalArg]] = mockCommandTeamService.getCommandTeams.mock.calls;
      expect(tenantIdArg).toEqual(tenant1Id);
      expect(principalArg.userId).toBeInstanceOf(UUID);
      expect(principalArg.tenantId).toBeInstanceOf(UUID);
      expect(principalArg.authenticated).toBe(true);
    });

    it('should handle empty string response from service', async () => {
      mockCommandTeamService.getCommandTeams.mockResolvedValue({ commandTeams: [] });

      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const responseBody = JSON.parse(response.body);
      expect(responseBody.commandTeams).toEqual([]);
    });

    it('should maintain response format consistency across calls', async () => {
      const response1Data = {
        commandTeams: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440001'),
            name: 'Team1',
            description: 'Desc1',
          },
        ],
      };
      const response2Data = { commandTeams: [] };

      mockCommandTeamService.getCommandTeams
        .mockResolvedValueOnce(response1Data)
        .mockResolvedValueOnce(response2Data);

      const response1 = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: { authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}` },
      });

      const response2 = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: { authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}` },
      });

      expect(response1.statusCode).toBe(200);
      expect(response2.statusCode).toBe(200);

      const body1 = JSON.parse(response1.body);
      const body2 = JSON.parse(response2.body);

      expect(body1).toHaveProperty('commandTeams');
      expect(body2).toHaveProperty('commandTeams');
      expect(Array.isArray(body1.commandTeams)).toBe(true);
      expect(Array.isArray(body2.commandTeams)).toBe(true);
    });
  });

  describe('Route security and validation', () => {
    it('should require authentication for all endpoints', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
      });

      expect(response.statusCode).toBe(401);
    });

    it('should validate OpenAPI schema against response', async () => {
      mockCommandTeamService.getCommandTeams.mockResolvedValue(sampleCommandTeamListResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);

      expect(responseBody).toHaveProperty('commandTeams');
      expect(Array.isArray(responseBody.commandTeams)).toBe(true);

      responseBody.commandTeams.forEach((item: any) => {
        expect(item).toHaveProperty('id');
        expect(item).toHaveProperty('name');
        expect(item).toHaveProperty('description');
        expect(typeof item.id).toBe('string');
        expect(typeof item.name).toBe('string');
        expect(typeof item.description === 'string' || item.description === null).toBe(true);
      });
    });

    it('should handle malformed authorization headers gracefully', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
        headers: {
          authorization: 'Invalid-Format',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(mockCommandTeamService.getCommandTeams).not.toHaveBeenCalled();
    });
  });
});
