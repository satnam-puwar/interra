import type { IInvitationService } from '@domain/interfaces/invitation-service';
import type { AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import { createMockAuthorizationService, createMockDiContainer, createMockInvitationService } from 'tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../tests/server-factory';
import guestInvitationRoutes from './guest-invitations.route';

// Keep jwt secret consistent with the test server helper
const jwtSecret =
  'f2a6f8b9e1c4d7e0a3b5c7d9e2f4a6b8c0d2e4f6a8b0c2d4e6f8a0b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b';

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

function buildFastifyWithGuestInvitations(
  invitationService: MockedObject<IInvitationService>,
  userPayload: AppTokenPayload,
): FastifyInstance {
  const fastify = buildFastifyTestServer();

  const mockAuthorizationService = createMockAuthorizationService();

  const diContainer = createMockDiContainer({
    invitationService,
    authorizationService: mockAuthorizationService,
  });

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

  // Register routes under /invitations/guests prefix as designed
  fastify.register(guestInvitationRoutes, { prefix: '/invitations/guests' });
  return fastify;
}

type GuestInvitationsTestContext = { userPayload: AppTokenPayload; token: string };

describe('guest invitations routes', () => {
  let invitationService: MockedObject<IInvitationService>;
  let fastify: FastifyInstance;

  beforeEach(async (context: GuestInvitationsTestContext) => {
    invitationService = createMockInvitationService();

    context.userPayload = createMockUserPayload();
    context.token = generateAuthToken(context.userPayload.userId, context.userPayload.externalAuthUserId);

    fastify = buildFastifyWithGuestInvitations(invitationService, context.userPayload);
    await fastify.ready();
  });

  describe('POST /invitations/guests', () => {
    it('creates guest invitations and returns DTO with urls', async (context: GuestInvitationsTestContext) => {
      const { userPayload, token } = context;
      const body = {
        emails: ['a@example.com', 'b@example.com'],
        linkExpiresAt: '2025-02-01',
        accountExpiresAt: '2025-12-31',
        purpose: 'Vendors',
        roleIds: [new UUID().attributes.value],
        groupIds: [new UUID().attributes.value],
      };

      const guestInvitation = {
        id: new UUID(),
        tenantId: userPayload.tenantId,
        email: 'a@example.com',
        token: 'tok-1',
        linkExpiresAt: new Date('2025-02-01T00:00:00.000Z'),
        accountExpiresAt: new Date('2025-12-31T00:00:00.000Z'),
        purpose: 'Vendors',
        acceptedAt: null,
        acceptedUserId: null,
        revokedAt: null,
        revokedBy: null,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-01T00:00:00.000Z'),
        createdBy: userPayload.userId,
        updatedBy: userPayload.userId,
        isDeleted: false,
        roles: [],
        groups: [],
      };

      invitationService.createGuestInvitations.mockResolvedValueOnce({
        guestInvitations: [guestInvitation],
        invitationUrls: [
          { email: 'a@example.com', url: 'https://example.test/invite/tok-1' },
          { email: 'b@example.com', url: 'https://example.test/invite/tok-2' },
        ],
      });

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests',
        payload: body,
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(201);
      expect(invitationService.createGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: userPayload.tenantId.attributes.value,
          emails: body.emails,
          linkExpiresAt: body.linkExpiresAt,
          accountExpiresAt: body.accountExpiresAt,
          createdBy: userPayload.userId.attributes.value,
          updatedBy: userPayload.userId.attributes.value,
          roleIds: expect.arrayContaining([expect.any(UUID)]),
          groupIds: expect.arrayContaining([expect.any(UUID)]),
        }),
      );

      const bodyJson = JSON.parse(res.body);
      expect(bodyJson).toHaveProperty('guestInvitations');
      expect(bodyJson).toHaveProperty('invitationUrls');
    });

    it('validates body and returns 400 for bad input', async (context: GuestInvitationsTestContext) => {
      const { userPayload, token } = context;
      const invalid = {
        emails: ['not-an-email'],
        linkExpiresAt: 'bad-date',
        accountExpiresAt: 'also-bad',
        purpose: 'ab', // too short
        roleIds: ['invalid-uuid'],
        groupIds: ['invalid-uuid'],
      } as any;

      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests',
        payload: invalid,
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('GET /invitations/guests', () => {
    it('returns guest invitations list with analytics', async (context: GuestInvitationsTestContext) => {
      const { userPayload, token } = context;

      const result = {
        guestInvitations: [
          {
            id: new UUID(),
            tenantId: userPayload.tenantId,
            email: 'a@example.com',
            token: 'tok-1',
            linkExpiresAt: new Date('2025-02-01T00:00:00.000Z'),
            accountExpiresAt: new Date('2025-12-31T00:00:00.000Z'),
            purpose: 'Vendors',
            acceptedAt: null,
            acceptedUserId: null,
            revokedAt: null,
            revokedBy: null,
            createdAt: new Date('2024-01-01T00:00:00.000Z'),
            updatedAt: new Date('2024-01-01T00:00:00.000Z'),
            createdBy: userPayload.userId,
            updatedBy: userPayload.userId,
            isDeleted: false,
            roles: [],
            groups: [],
          },
        ],
        pagination: { total: 1, page: 1, limit: 20 },
        analytics: { totalInvitations: 1, pending: 1, accepted: 0, expired: 0 },
      };
      invitationService.getGuestInvitations.mockResolvedValueOnce(result as any);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(invitationService.getGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: userPayload.tenantId.attributes.value,
          pagination: { page: 1, limit: 20 },
        }),
      );

      const bodyJson = JSON.parse(res.body);
      expect(bodyJson).toHaveProperty('guestInvitations');
      expect(bodyJson).toHaveProperty('pagination');
      expect(bodyJson).toHaveProperty('analytics');
    });

    it('handles pagination, sorting, filters and search', async (context: GuestInvitationsTestContext) => {
      const { token } = context;
      invitationService.getGuestInvitations.mockResolvedValueOnce({
        guestInvitations: [],
        pagination: { total: 0, page: 2, limit: 10 },
        analytics: { totalInvitations: 0, pending: 0, accepted: 0, expired: 0 },
      } as any);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests?page=2&limit=10&sortBy=email&sortDir=desc&status=pending&roleIds=11111111-1111-1111-1111-111111111111&groupIds=22222222-2222-2222-2222-222222222222&email=a%40example.com&search=vend',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode).toBe(200);
    });
  });

  describe('GET /invitations/guests/token/:token', () => {
    it('returns details by token for public route', async () => {
      invitationService.getGuestInvitationByToken.mockResolvedValueOnce({
        token: 'tok-1',
        email: 'a@example.com',
        agency: 'ACME',
      });

      const res = await fastify.inject({ method: 'GET', url: '/invitations/guests/token/tok-1' });
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body).toEqual({ token: 'tok-1', email: 'a@example.com', agency: 'ACME' });
    });

    it('returns 404 for invalid token', async () => {
      invitationService.getGuestInvitationByToken.mockResolvedValueOnce(null);
      const res = await fastify.inject({ method: 'GET', url: '/invitations/guests/token/bad' });
      expect(res.statusCode).toBe(404);
    });
  });

  describe('GET /invitations/guests/verify-email', () => {
    it('returns valid true when token is valid', async () => {
      invitationService.verifyGuestInvitationToken.mockResolvedValueOnce(true);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests/verify-email?token=tok-valid',
      });
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body).toEqual({ valid: true, message: 'Email verification successful.' });
    });

    it('returns valid false when token is invalid', async () => {
      invitationService.verifyGuestInvitationToken.mockResolvedValueOnce(false);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests/verify-email?token=tok-bad',
      });
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body).toEqual({
        valid: false,
        message: 'The invitation token is invalid or has been corrupted.',
      });
    });

    it('returns 400 when token is missing', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/invitations/guests/verify-email' });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('POST /invitations/guests/token/:token/signup', () => {
    it('creates a guest user account when payload is valid', async () => {
      invitationService.acceptGuestInvitation.mockResolvedValueOnce();
      const payload = {
        firstName: 'Ada',
        lastName: 'Lovelace',
        password: 'Password1!@#',
        confirmPassword: 'Password1!@#',
        email: 'a@example.com',
        username: 'ada',
      };
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests/token/tok-1/signup',
        payload,
      });
      expect(res.statusCode).toBe(201);
      expect(invitationService.acceptGuestInvitation).toHaveBeenCalledWith('tok-1', payload);
    });

    it('returns 400 when password and confirmPassword mismatch', async () => {
      const payload = {
        firstName: 'Ada',
        lastName: 'Lovelace',
        password: 'Password1!@#',
        confirmPassword: 'Mismatch123',
        email: 'a@example.com',
        username: 'ada',
      };
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests/token/tok-1/signup',
        payload,
      });
      expect(res.statusCode).toBe(400);
      expect(invitationService.acceptGuestInvitation).not.toHaveBeenCalled();
    });
  });

  describe('GET /invitations/guests/:id', () => {
    it('returns guest invitation details by id', async (context: GuestInvitationsTestContext) => {
      const { userPayload, token } = context;
      const invitation = {
        id: new UUID(),
        tenantId: userPayload.tenantId,
        email: 'a@example.com',
        token: 'tok-1',
        linkExpiresAt: new Date('2025-02-01T00:00:00.000Z'),
        accountExpiresAt: new Date('2025-12-31T00:00:00.000Z'),
        purpose: 'Vendors',
        acceptedAt: null,
        acceptedUserId: null,
        revokedAt: null,
        revokedBy: null,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-01T00:00:00.000Z'),
        createdBy: userPayload.userId,
        updatedBy: userPayload.userId,
        isDeleted: false,
        roles: [],
        groups: [],
      };

      invitationService.getGuestInvitationById.mockResolvedValueOnce(invitation as any);

      const id = new UUID().attributes.value;
      const res = await fastify.inject({
        method: 'GET',
        url: `/invitations/guests/${id}`,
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

    it('returns 404 when not found', async (context: GuestInvitationsTestContext) => {
      const { userPayload, token } = context;
      invitationService.getGuestInvitationById.mockResolvedValueOnce(null as any);
      const id = new UUID().attributes.value;
      const res = await fastify.inject({
        method: 'GET',
        url: `/invitations/guests/${id}`,
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });
      expect(res.statusCode).toBe(404);
    });

    it('returns 400 for invalid id format', async (context: GuestInvitationsTestContext) => {
      const { token } = context;
      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests/invalid-uuid',
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': new UUID().attributes.value,
        },
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('POST /invitations/guests/revoke', () => {
    it('revokes guest invitations successfully', async (context: GuestInvitationsTestContext) => {
      const { userPayload, token } = context;
      const invite = {
        id: new UUID(),
        tenantId: userPayload.tenantId,
        email: 'a@example.com',
        token: 'tok-1',
        linkExpiresAt: new Date('2025-02-01T00:00:00.000Z'),
        accountExpiresAt: new Date('2025-12-31T00:00:00.000Z'),
        purpose: 'Vendors',
        acceptedAt: null,
        acceptedUserId: null,
        revokedAt: new Date('2024-02-01T00:00:00.000Z'),
        revokedBy: userPayload.userId,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-01T00:00:00.000Z'),
        createdBy: userPayload.userId,
        updatedBy: userPayload.userId,
        isDeleted: false,
        roles: [],
        groups: [],
      };

      invitationService.revokeGuestInvitation.mockResolvedValueOnce([invite] as any);

      const ids = [new UUID().attributes.value];
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests/revoke',
        payload: { invitationIds: ids },
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(invitationService.revokeGuestInvitation).toHaveBeenCalledWith(
        expect.arrayContaining([expect.any(UUID)]),
        expect.any(Object),
        userPayload.tenantId,
      );
      const arr = JSON.parse(res.body);
      expect(Array.isArray(arr)).toBe(true);
      expect(arr).toHaveLength(1);
    });

    it('validates UUID array and returns 400 for bad input', async (context: GuestInvitationsTestContext) => {
      const { token } = context;
      const res = await fastify.inject({
        method: 'POST',
        url: '/invitations/guests/revoke',
        payload: { invitationIds: ['invalid-uuid'] },
        headers: { authorization: `Bearer ${token}`, 'x-tenant-id': new UUID().attributes.value },
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('PATCH /invitations/guests/extend-expiry', () => {
    it('extends link expiry and returns 200', async (context: GuestInvitationsTestContext) => {
      const { token, userPayload } = context;
      const id = new UUID().attributes.value;
      const res = await fastify.inject({
        method: 'PATCH',
        url: `/invitations/guests/extend-expiry`,
        headers: { authorization: `Bearer ${token}` },
        payload: { invitationIds: [id], newExpiry: '2026-12-31T12:00:00Z' },
      });

      expect(res.statusCode).toBe(200);
      // The route forwards the ids, date and principal; depending on wiring there may
      // be an extra tenant arg. Inspect the actual call to make robust assertions.
      expect(invitationService.extendGuestInvitationExpiry).toHaveBeenCalled();
      const [[idsArg, dateArg, principalArg]] = invitationService.extendGuestInvitationExpiry.mock.calls;
      // first arg should be an array containing UUID(s)
      expect(Array.isArray(idsArg)).toBe(true);
      expect(idsArg).toEqual(expect.arrayContaining([expect.any(UUID)]));
      // second arg should be a Date
      expect(dateArg).toEqual(expect.any(Date));
      // third arg should be a principal-like object that includes userId and tenantId
      expect(principalArg).toEqual(
        expect.objectContaining({ userId: userPayload.userId, tenantId: userPayload.tenantId }),
      );
    });

    it('extends account expiry and returns 200', async (context: GuestInvitationsTestContext) => {
      const { token } = context;
      const id = new UUID().attributes.value;
      const res = await fastify.inject({
        method: 'PATCH',
        url: `/invitations/guests/extend-expiry`,
        headers: { authorization: `Bearer ${token}` },
        payload: { invitationIds: [id], newExpiry: '2026-01-01T10:00:00Z' },
      });
      expect(res.statusCode).toBe(200);
    });

    it('returns 400 for invalid id', async (context: GuestInvitationsTestContext) => {
      const { token } = context;
      const res = await fastify.inject({
        method: 'PATCH',
        url: `/invitations/guests/extend-expiry`,
        headers: { authorization: `Bearer ${token}` },
        payload: { invitationIds: ['not-a-uuid'], newExpiry: '2026-12-31' },
      });
      expect(res.statusCode).toBe(400);
    });

    it('returns 400 for invalid date format', async (context: GuestInvitationsTestContext) => {
      const { token } = context;
      const id = new UUID().attributes.value;
      const res = await fastify.inject({
        method: 'PATCH',
        url: `/invitations/guests/extend-expiry`,
        headers: { authorization: `Bearer ${token}` },
        payload: { invitationIds: [id], newExpiry: 'bad-date' },
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('DELETE /invitations/guests/:id', () => {
    it('deletes guest invitations (bulk) and returns 200', async (context: GuestInvitationsTestContext) => {
      const { token, userPayload } = context;
      const id = new UUID().attributes.value;
      const res = await fastify.inject({
        method: 'DELETE',
        url: '/invitations/guests',
        payload: { invitationIds: [id] },
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });
      expect(res.statusCode).toBe(200);
      expect(invitationService.deleteGuestInvitations).toHaveBeenCalledWith(
        expect.arrayContaining([expect.any(UUID)]),
        expect.objectContaining({ userId: userPayload.userId, tenantId: userPayload.tenantId }),
        expect.any(UUID),
      );
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('message');
    });

    it('returns 404 when service throws NotFoundError (bulk)', async (context: GuestInvitationsTestContext) => {
      const { token, userPayload } = context;
      const id = new UUID().attributes.value;
      invitationService.deleteGuestInvitations.mockRejectedValueOnce(
        new (class extends Error {
          statusCode = 404;
        })('not found'),
      );
      const res = await fastify.inject({
        method: 'DELETE',
        url: '/invitations/guests',
        payload: { invitationIds: [id] },
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });
      expect(res.statusCode).toBe(404);
    });

    it('returns 400 for invalid id format (bulk)', async (context: GuestInvitationsTestContext) => {
      const { token, userPayload } = context;
      const res = await fastify.inject({
        method: 'DELETE',
        url: '/invitations/guests',
        payload: { invitationIds: ['not-a-uuid'] },
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('GET /invitations/guests/export', () => {
    it('exports guest invitations and returns transformed json array', async (context: GuestInvitationsTestContext) => {
      const { token, userPayload } = context;

      // Build a minimal domain-shaped GuestInvitation entity that matches the
      // expectations of transformGuestInvitationExportToDTO() used by the route.
      const guestEntity = {
        id: { attributes: { value: new UUID().attributes.value } },
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-01T00:00:00.000Z'),
        isDeleted: false,
        attributes: {
          tenantId: userPayload.tenantId,
          email: 'a@example.com',
          token: 'tok-1',
          linkExpiresAt: new Date('2025-02-01T00:00:00.000Z'),
          accountExpiresAt: new Date('2025-12-31T00:00:00.000Z'),
          purpose: 'Vendors',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          // roleIds/groupIds expected to be arrays of UUID-like objects with attributes.value
          roleIds: [{ attributes: { value: new UUID().attributes.value } }],
          groupIds: [{ attributes: { value: new UUID().attributes.value } }],
        },
      };

      (invitationService as any).exportGuestInvitations = vi.fn().mockResolvedValueOnce([guestEntity] as any);

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests/export',
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      const bodyJson = JSON.parse(res.body);
      expect(Array.isArray(bodyJson)).toBe(true);
      expect(bodyJson[0]).toHaveProperty('email', 'a@example.com');
      // roles/groups should be arrays of UUID strings in the exported DTO
      expect(Array.isArray(bodyJson[0].roles)).toBe(true);
      expect(Array.isArray(bodyJson[0].groups)).toBe(true);
      expect(invitationService.exportGuestInvitations).toHaveBeenCalledWith(expect.anything(), expect.anything());
    });

    it('returns 500 when export service errors', async (context: GuestInvitationsTestContext) => {
      const { token, userPayload } = context;
      (invitationService as any).exportGuestInvitations = vi.fn().mockRejectedValueOnce(new Error('export-fail'));

      const res = await fastify.inject({
        method: 'GET',
        url: '/invitations/guests/export',
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(500);
    });
  });
});
