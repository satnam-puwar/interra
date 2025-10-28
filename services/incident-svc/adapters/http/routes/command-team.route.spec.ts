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
import type { CommandTeamAttributes } from '@domain/entities';
import { CommandTeam } from '@domain/entities';
import { transformCommandTeamToDTO } from '@app/dtos';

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

  const createMockCommandTeam = (attributes: CommandTeamAttributes): CommandTeam => {
    return new CommandTeam(attributes, {
      id: new UUID(),
      createdBy: user1Id,
      updatedBy: user1Id,
    });
  };

  const sampleCommandTeamListResponse = [
    createMockCommandTeam({
      tenantId: tenant1Id,
      name: 'Alpha Team',
      description: 'First response team',
    }),
    createMockCommandTeam({
      tenantId: tenant1Id,
      name: 'Bravo Team',
      description: 'Secondary response team',
    }),
    createMockCommandTeam({
      tenantId: tenant1Id,
      name: 'Charlie Team',
    }),
  ];

  const expectedSerializedResponse = sampleCommandTeamListResponse.map(transformCommandTeamToDTO);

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
      expect(responseBody).toHaveLength(3);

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
      const emptyResponse: CommandTeam[] = [];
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
      expect(responseBody).toHaveLength(0);

      expect(mockCommandTeamService.getCommandTeams).toHaveBeenCalledWith(
        tenant1Id,
        expect.any(Object),
      );
    });

    it('should handle command teams with null descriptions', async () => {
      const responseWithNulls = [
        createMockCommandTeam({
          tenantId: tenant1Id,
          name: 'Team With Description',
          description: 'This has a description',
        }),
        createMockCommandTeam({
          tenantId: tenant1Id,
          name: 'Team Without Description',
        }),
      ];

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
      expect(responseBody).toHaveLength(2);
      expect(responseBody[0].attributes.description).toBe('This has a description');
      expect(responseBody[1].attributes.description).toBeUndefined();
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

      mockCommandTeamService.getCommandTeams.mockResolvedValue([]);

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

      mockCommandTeamService.getCommandTeams.mockResolvedValue([]);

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
  });

  describe('Route security and validation', () => {
    it('should require authentication for all endpoints', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/command-teams',
      });

      expect(response.statusCode).toBe(401);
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
