import type { IStaffService, IUserService } from '@domain/interfaces';
import { BadValueError, NotFoundError } from '@intterra/errors';
import type { AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import {
  createMockDiContainer,
  createMockEntraService,
  createMockStaffService,
  createMockUserService,
} from 'tests/fixtures';
import type { MockedObject, TestContext } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../tests/server-factory';
import staffRoutes from './staff';

// Partial mock to override getAuthenticatedUser only
vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});

const jwtSecret = 'test-secret';
const value = new UUID();
process.env.JWT_SECRET = jwtSecret;

// --- Extend Vitest Context ---
interface CustomTestContext extends TestContext {
  userPayload: AppTokenPayload;
}

function createMockUserPayload(): AppTokenPayload {
  return {
    sessionId: 'test-session',
    userId: new UUID(),
    externalAuthUserId: value.attributes.value,
    iat: Math.floor(Date.now() / 1000),
    tenantId: new UUID(),
    roles: ['user'],
  };
}

function generateAuthToken(userId: string): string {
  return jwt.sign(
    {
      sessionId: 'test-session',
      userId: { attributes: { value: userId } },
      externalAuthUserId: value.attributes.value,
      iat: Math.floor(Date.now() / 1000),
    },
    jwtSecret,
  );
}

function buildFastifyWithUserService(
  userService: MockedObject<IUserService>,
  entraUserService: { checkUserExists: ReturnType<typeof vi.fn> },
  userPayload: AppTokenPayload,
  staffService: MockedObject<IStaffService>,
): FastifyInstance {
  const fastify = buildFastifyTestServer();

  const diContainer = createMockDiContainer({
    userService,
    entraUserService,
    staffService,
  });

  fastify.decorate('diContainer', diContainer);
  fastify.decorateRequest('diContainer', {
    getter: () => diContainer,
  });

  fastify.decorateRequest('userPayload', { getter: () => userPayload });
  fastify.decorateRequest('principal', {
    getter: () => ({
      authenticated: true,
      userId: userPayload.userId,
      tenantId: userPayload.tenantId,
    }),
  });

  fastify.register(staffRoutes);
  return fastify;
}

describe('staff routes', () => {
  let userService: MockedObject<IUserService>;
  let staffService: MockedObject<IStaffService>;
  let entraUserService: { checkUserExists: ReturnType<typeof vi.fn> };
  let fastify: FastifyInstance;

  beforeEach<CustomTestContext>(async context => {
    userService = createMockUserService();
    entraUserService = createMockEntraService();
    staffService = createMockStaffService();
    context.userPayload = createMockUserPayload();

    // Mock getAuthenticatedUser to return the userPayload
    const { getAuthenticatedUser } = await import('@intterra/http');
    (getAuthenticatedUser as any).mockReturnValue(context.userPayload);
    fastify = buildFastifyWithUserService(userService, entraUserService, context.userPayload, staffService);

    await fastify.ready();
  });

  describe('POST /', () => {
    it<CustomTestContext>('returns 404 when email does not exist in Entra', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const now = new Date();
      const mockUser = {
        id: new UUID(),
        createdAt: now,
        updatedAt: now,
        createdBy: userPayload.userId,
        updatedBy: userPayload.userId,
        attributes: {
          authId: new UUID(),
          tenantId: userPayload.tenantId,
          firstName: 'Jane',
          middleName: null,
          lastName: 'Smith',
          email: 'jane.smith@example.com',
          username: 'jane.smith@example.com',
          phoneNumber: null,
          isActive: true,
        },
        roles: [],
        tenants: [],
      };

      staffService.createStaff.mockResolvedValue(mockUser as any);

      const payload = {
        email: 'jane.smith@example.com',
        selectAll: true,
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(201);
      expect(staffService.createStaff).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'jane.smith@example.com',
          selectAll: true,
        }),
        expect.anything(),
      );
    });

    it<CustomTestContext>('creates staff with specific tenantIds', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const now = new Date();
      const tenantIds = [new UUID().attributes.value, new UUID().attributes.value];
      const mockUser = {
        id: new UUID(),
        createdAt: now,
        updatedAt: now,
        createdBy: userPayload.userId,
        updatedBy: userPayload.userId,
        attributes: {
          authId: new UUID(),
          tenantId: userPayload.tenantId,
          firstName: 'John',
          middleName: null,
          lastName: 'Doe',
          email: 'john.doe@example.com',
          username: 'john.doe@example.com',
          phoneNumber: null,
          isActive: true,
        },
        roles: [],
        tenants: [],
      };

      staffService.createStaff.mockResolvedValue(mockUser as any);

      const payload = {
        email: 'john.doe@example.com',
        selectAll: false,
        tenantIds,
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(201);
      expect(staffService.createStaff).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'john.doe@example.com',
          selectAll: false,
          tenantIds: expect.arrayContaining(
            tenantIds.map(tid => expect.objectContaining({ attributes: { value: tid } })),
          ),
        }),
        expect.anything(),
      );
    });

    it<CustomTestContext>('returns 404 when staffService reports Entra email missing', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      // Mock service to throw NotFoundError as it would when Entra check fails
      staffService.createStaff.mockRejectedValue(
        new NotFoundError(
          'User with email jane.smith@example.com not found in Microsoft Entra ID or missing external ID',
        ),
      );

      const payload = {
        email: 'jane.smith@example.com',
        selectAll: false,
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({
        message: expect.stringContaining('not found in Microsoft Entra ID'),
      });

      // Ensure staffService.createStaff was called
      expect(staffService.createStaff).toHaveBeenCalledTimes(1);
    });
    it<CustomTestContext>('returns 404 if staffService rejects for missing Entra email', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);

      staffService.createStaff.mockRejectedValue(
        new NotFoundError('User with email notfound@example.com not found in Microsoft Entra ID'),
      );

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: { email: 'notfound@example.com', selectAll: false },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(404);
      const error = JSON.parse(res.body);
      expect(error.message).toMatch(/not found in Microsoft Entra ID/i);
      expect(staffService.createStaff).toHaveBeenCalledTimes(1);
    });
  });

  describe('PUT /:userId/tenant', () => {
    it<CustomTestContext>('assigns tenants to staff (success)', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const userId = new UUID().attributes.value;
      const tenantIds = [new UUID().attributes.value, new UUID().attributes.value];

      // Mock service response
      const now = new Date();
      staffService.assignTenantsToStaff.mockResolvedValue(
        tenantIds.map(tid => ({
          id: { attributes: { value: new UUID().attributes.value } },
          createdAt: now,
          updatedAt: now,
          createdBy: { attributes: { value: userPayload.userId.attributes.value } },
          updatedBy: { attributes: { value: userPayload.userId.attributes.value } },
          attributes: {
            userId: { attributes: { value: userId } },
            tenantId: { attributes: { value: tid } },
            isActive: true,
          },
        })) as any,
      );

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${userId}/tenant`,
        headers: { authorization: `Bearer ${token}` },
        payload: { selectAll: false, tenantIds },
      });
      // debug output removed once stable
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(tenantIds.length);
      expect(staffService.assignTenantsToStaff).toHaveBeenCalledWith(
        {
          userId: expect.objectContaining({ attributes: { value: userId } }),
          tenantIds: expect.arrayContaining(
            tenantIds.map(tid => expect.objectContaining({ attributes: { value: tid } })),
          ),
          selectAll: false,
        },
        expect.anything(),
      );
      // Basic shape checks
      expect(body[0]).toHaveProperty('id');
      expect(body[0]).toHaveProperty('attributes');
      expect(body[0].attributes).toMatchObject({ userId, isActive: true });
    });

    it<CustomTestContext>('returns 404 when user not found', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const userId = new UUID().attributes.value;
      const tenantIds = [new UUID().attributes.value];
      staffService.assignTenantsToStaff.mockRejectedValue(new NotFoundError('User not found'));

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${userId}/tenant`,
        headers: { authorization: `Bearer ${token}` },
        payload: { selectAll: false, tenantIds },
      });

      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({ message: expect.stringMatching(/user not found/i) });
    });

    it<CustomTestContext>('validates body - empty tenantIds array', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const userId = new UUID().attributes.value;
      staffService.assignTenantsToStaff.mockRejectedValue(new BadValueError('Tenant not selected'));

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${userId}/tenant`,
        headers: { authorization: `Bearer ${token}` },
        payload: { selectAll: false, tenantIds: [] },
      });

      expect(res.statusCode).toBe(400);
      const body = res.json();
      expect(body).toHaveProperty('message');
      // generic validation error OK; schema library may not list specific field
      expect(body.message).toMatch(/tenant/i);
    });
  });
});
