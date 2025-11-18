import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import invitationsRoutes from './invitations.route';

// Shared types from service/lib
import type { IInvitationService } from '@domain/interfaces/invitation-service';
import type { AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import { createMockDiContainer, createMockInvitationService } from 'tests/fixtures';
import { buildFastifyTestServer } from '../tests/server-factory';

// Keep jwt secret consistent with the test server helper
const jwtSecret =
  'f2a6f8b9e1c4d7e0a3b5c7d9e2f4a6b8c0d2e4f6a8b0c2d4e6f8a0b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d3e5f7a9b';

// Minimal AppTokenPayload shape used by buildFastifyTestServer auth plugin
function createMockUserPayload(): AppTokenPayload {
  const external = new UUID();
  return {
    sessionId: 'test-session',
    userId: new UUID(),
    externalAuthUserId: external.attributes.value,
    iat: Math.floor(Date.now() / 1000),
    tenantId: new UUID(),
    roles: [],
  };
}

function generateAuthToken(userId: UUID, externalAuthUserId: string): string {
  return jwt.sign(
    {
      sessionId: 'test-session',
      userId: userId.attributes.value,
      externalAuthUserId,
      iat: Math.floor(Date.now() / 1000),
    },
    jwtSecret,
  );
}

function buildFastifyWithInvitations(
  invitationService: MockedObject<IInvitationService>,
  userPayload: AppTokenPayload,
): FastifyInstance {
  const fastify = buildFastifyTestServer();

  const mockAuthorizationService = {
    can: vi.fn().mockResolvedValue(true),
    enforceOrThrow: vi.fn().mockResolvedValue(undefined),
  };

  const diContainer = createMockDiContainer({
    invitationService,
    authorizationService: mockAuthorizationService,
  });

  // Inject DI and identity context expected by middlewares/routes
  fastify.decorate('diContainer', diContainer);
  fastify.decorateRequest('diContainer', { getter: () => diContainer });
  fastify.decorateRequest('userPayload', { getter: () => userPayload });
  fastify.decorateRequest('principal', {
    getter: () => ({
      authenticated: true,
      userId: userPayload.userId,
      tenantId: userPayload.tenantId,
    }),
  });

  // Register routes under /invitations prefix as intended
  fastify.register(invitationsRoutes, { prefix: '/invitations' });
  return fastify;
}

// Helpers for mocked service return types
function mockUserInvitationsList(): any {
  return {
    userInvitations: [
      {
        id: new UUID().attributes.value,
        tenantId: new UUID().attributes.value,
        purpose: 'Test',
        token: 'token-1',
        targetAudience: 'ANY_AUTHENTICATED_USER',
        expiresAt: new Date('2025-01-01T00:00:00.000Z'),
        revokedAt: null,
        revokedBy: null,
        lastUsedAt: null,
        createdAt: new Date('2024-12-01T00:00:00.000Z'),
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
      totalUsers: 0,
    },
  };
}

type InvitationsTestContext = { userPayload: AppTokenPayload; token: string };

describe('invitations routes', () => {
  let invitationService: MockedObject<IInvitationService>;
  let fastify: FastifyInstance;

  beforeEach(async (context: InvitationsTestContext) => {
    invitationService = createMockInvitationService();

    context.userPayload = createMockUserPayload();
    context.token = generateAuthToken(context.userPayload.userId, context.userPayload.externalAuthUserId);

    fastify = buildFastifyWithInvitations(invitationService, context.userPayload);
    await fastify.ready();
  });

  describe('POST /invitations', () => {
    it('creates a user invitation and returns DTO', async (context: InvitationsTestContext) => {
      const { userPayload, token } = context;
      const body = {
        purpose: 'Recruitment',
        targetAudience: 'ANY_AUTHENTICATED_USER',
        expiresAt: '2025-01-10',
        roleIds: [new UUID().attributes.value],
        groupIds: [new UUID().attributes.value],
      };

      // Mock service result (shape consumed by transformInvitationToDTO)
      invitationService.createInvitationLink.mockResolvedValueOnce({
        invitationData: {
          id: new UUID().attributes.value,
          tenantId: userPayload.tenantId.attributes.value,
          purpose: body.purpose,
          token: 'abc',
          targetAudience: 'ANY_AUTHENTICATED_USER' as any,
          expiresAt: new Date('2025-01-10T00:00:00.000Z'),
          revokedAt: null,
          revokedBy: null,
          lastUsedAt: null,
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          updatedAt: new Date('2024-01-01T00:00:00.000Z'),
          createdBy: userPayload.userId.attributes.value,
          updatedBy: userPayload.userId.attributes.value,
          isDeleted: false,
          roleIds: [new UUID()],
          groupIds: [new UUID()],
        },
        invitationUrl: 'https://example.test/invite/abc',
      });

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations',
        payload: body,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(201);
      expect(invitationService.createInvitationLink).toHaveBeenCalledTimes(1);

      const [[callArgs]] = (invitationService.createInvitationLink as any).mock.calls;
      expect(callArgs).toEqual(
        expect.objectContaining({
          tenantId: userPayload.tenantId.attributes.value,
          purpose: body.purpose,
          targetAudience: body.targetAudience,
          expiresAt: body.expiresAt,
          createdBy: userPayload.userId.attributes.value,
          updatedBy: userPayload.userId.attributes.value,
          roleIds: expect.arrayContaining([expect.any(UUID)]),
          groupIds: expect.arrayContaining([expect.any(UUID)]),
        }),
      );
    });

    it('validates body and returns 400 for bad input', async (context: InvitationsTestContext) => {
      const { token } = context;
      const invalid = {
        purpose: 'aa', // too short
        targetAudience: 'INVALID',
        expiresAt: 'not-a-date',
        roleIds: ['invalid-uuid'],
        groupIds: ['invalid-uuid'],
      } as any;

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations',
        payload: invalid,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe('GET /invitations', () => {
    it('returns user invitations list with analytics', async (context: InvitationsTestContext) => {
      const { userPayload, token } = context;
      const mockList = mockUserInvitationsList();
      invitationService.getUserInvitations.mockResolvedValueOnce(mockList as any);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(invitationService.getUserInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: userPayload.tenantId.attributes.value,
          pagination: { page: 1, limit: 20, offset: 0 },
          filters: expect.objectContaining({ tenantId: userPayload.tenantId.attributes.value }),
        }),
      );
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('userInvitations');
      expect(body).toHaveProperty('pagination');
      expect(body).toHaveProperty('analytics');
    });

    it('handles pagination and sort query params', async (context: InvitationsTestContext) => {
      const { token } = context;
      invitationService.getUserInvitations.mockResolvedValueOnce(mockUserInvitationsList() as any);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations?page=2&limit=10&sortBy=createdAt&sortDir=desc&status=pending&status=revoked',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
    });
  });

  describe('POST /invitations/extend', () => {
    it('extends expiration for given invitations', async (context: InvitationsTestContext) => {
      const { userPayload, token } = context;
      invitationService.extendInvitationExpiration.mockResolvedValueOnce();

      const newExpiresAt = '2025-02-01';
      const ids = [new UUID().attributes.value, new UUID().attributes.value];

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/extend',
        payload: { newExpiresAt, invitationIds: ids },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(invitationService.extendInvitationExpiration).toHaveBeenCalledWith(
        expect.any(Date),
        expect.arrayContaining([expect.any(UUID)]),
        expect.objectContaining({ tenantId: userPayload.tenantId }),
      );
    });

    it('validates request body and returns 400 for bad input', async (context: InvitationsTestContext) => {
      const { token } = context;
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/extend',
        payload: { newExpiresAt: 'bad-date', invitationIds: ['invalid-uuid'] },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe('POST /invitations/revoke', () => {
    it('revokes invitations successfully', async (context: InvitationsTestContext) => {
      const { userPayload, token } = context;
      invitationService.revokeInvitations.mockResolvedValueOnce();
      const ids = [new UUID().attributes.value];

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/revoke',
        payload: { invitationIds: ids },
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(invitationService.revokeInvitations).toHaveBeenCalled();
    });

    it('validates UUID array and returns 400 for bad input', async (context: InvitationsTestContext) => {
      const { token } = context;
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/revoke',
        payload: { invitationIds: ['invalid-uuid'] },
        headers: { authorization: `Bearer ${token}`, 'x-tenant-id': new UUID().attributes.value },
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('DELETE /invitations', () => {
    it('deletes invitations successfully', async (context: InvitationsTestContext) => {
      const { userPayload, token } = context;
      invitationService.deleteInvitations.mockResolvedValueOnce();
      const ids = [new UUID().attributes.value];

      const res = await fastify.inject({
        method: 'DELETE',
        url: '/invitations',
        payload: { invitationIds: ids },
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(invitationService.deleteInvitations).toHaveBeenCalled();
    });

    it('validates UUID array and returns 400 for bad input', async (context: InvitationsTestContext) => {
      const { token } = context;
      const res = await fastify.inject({
        method: 'DELETE',
        url: '/invitations',
        payload: { invitationIds: ['invalid-uuid'] },
        headers: { authorization: `Bearer ${token}`, 'x-tenant-id': new UUID().attributes.value },
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('GET /invitations/:id', () => {
    it('returns invitation details by id', async (context: InvitationsTestContext) => {
      const { userPayload, token } = context;
      invitationService.getInvitationById.mockResolvedValueOnce({
        invitationDetails: {
          id: new UUID(),
          tenantId: userPayload.tenantId,
          purpose: 'Recruitment',
          token: 'abc',
          targetAudience: 'ANY_AUTHENTICATED_USER',
          expiresAt: new Date('2025-01-10T00:00:00.000Z'),
          revokedAt: null,
          lastUsedAt: null,
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          isDeleted: false,
          roles: [],
          groups: [],
        },
        analytics: { totalUsage: 0, lastUsedAt: null, daysLeftToExpire: 10 },
        recentUsages: [],
      } as any);

      const id = new UUID().attributes.value;
      const res = await fastify.inject({
        method: 'GET',
        url: `/invitations/${id}`,
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('id');
      expect(body).toHaveProperty('attributes');
    });

    it('returns 404 when not found', async (context: InvitationsTestContext) => {
      const { userPayload, token } = context;
      invitationService.getInvitationById.mockResolvedValueOnce(null as any);
      const id = new UUID().attributes.value;

      const res = await fastify.inject({
        method: 'GET',
        url: `/invitations/${id}`,
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(404);
    });

    it('returns 400 for invalid id format', async (context: InvitationsTestContext) => {
      const { token } = context;
      const res = await fastify.inject({
        method: 'GET',
        url: `/invitations/invalid-uuid`,
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': new UUID().attributes.value,
        },
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('POST /invitations/accept', () => {
    it('accepts an invitation token and returns 200', async (context: InvitationsTestContext) => {
      const { userPayload, token } = context;
      invitationService.acceptInvitation.mockResolvedValueOnce();

      const payload = { token: 'invite-token-123' };

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/accept',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(invitationService.acceptInvitation).toHaveBeenCalledTimes(1);

      const [[calledToken, calledPrincipal, calledResolvedTenantId]] = (invitationService.acceptInvitation as any).mock
        .calls;

      expect(calledToken).toBe(payload.token);
      // principal should include tenantId from the test payload
      expect(calledPrincipal).toEqual(expect.objectContaining({ tenantId: userPayload.tenantId }));
      // resolved tenant id should be the tenant UUID object we decorate on the request
      expect(calledResolvedTenantId).toEqual(userPayload.tenantId);
    });

    it('returns 400 when token is missing', async (context: InvitationsTestContext) => {
      const { token, userPayload } = context;
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/accept',
        payload: {},
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe('GET /invitations/export', () => {
    it('returns transformed json array on success', async (context: InvitationsTestContext) => {
      const { userPayload, token } = context;

      // Build a minimal domain-shaped Invitation entity matching transformInvitationExportToDTO
      const invEntity = {
        id: { attributes: { value: new UUID().attributes.value } },
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-02T00:00:00.000Z'),
        isDeleted: false,
        attributes: {
          purpose: 'Recruitment',
          targetAudience: 'ANY_AUTHENTICATED_USER',
          expiresAt: new Date('2025-01-10T00:00:00.000Z'),
          revokedAt: null,
          lastUsedAt: null,
          // roleIds/groupIds are arrays of UUID-like objects with attributes.value
          roleIds: [{ attributes: { value: new UUID().attributes.value } }],
          groupIds: [{ attributes: { value: new UUID().attributes.value } }],
        },
      };

      (invitationService as any).exportInvitations = vi.fn().mockResolvedValueOnce([invEntity] as any);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/export',
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(Array.isArray(body)).toBe(true);
      expect(body[0]).toHaveProperty('purpose', 'Recruitment');
      // roles/groups in exported DTO should be arrays of UUID strings
      expect(Array.isArray(body[0].roles)).toBe(true);
      expect(Array.isArray(body[0].groups)).toBe(true);
      expect((invitationService as any).exportInvitations).toHaveBeenCalledWith(
        userPayload.tenantId,
        expect.objectContaining({ tenantId: userPayload.tenantId }),
      );
    });

    it('returns 500 when export fails', async (context: InvitationsTestContext) => {
      const { token, userPayload } = context;
      (invitationService as any).exportInvitations = vi.fn().mockRejectedValueOnce(new Error('export failure'));

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/export',
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBeGreaterThanOrEqual(500);
    });
  });
});
