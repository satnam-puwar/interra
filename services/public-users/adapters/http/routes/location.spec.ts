import { Location } from '@domain/entities/location';
import type { Principal } from '@intterra/authz';
import type { AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicUsersAPIDIContainer } from '../../../di';
import { buildFastifyTestServer } from '../tests/server-factory';
import locationRoutes from './location';
// (NotFoundError not needed directly; errors are asserted via status codes)

// Helper to create token payload
function createTokenPayload(overrides: Partial<AppTokenPayload> = {}): AppTokenPayload {
  return {
    sessionId: 'session',
    userId: new UUID(),
    externalAuthUserId: new UUID().attributes.value,
    roles: [],
    iat: Math.floor(Date.now() / 1000),
    tenantId: new UUID(),
    ...overrides,
  };
}

// Helper to build a Location entity with correct domain invariants
function buildLocation(
  userId: UUID,
  overrides: Partial<Parameters<typeof Location.create>[0]> = {},
): Location {
  return Location.create({
    userId,
    name: overrides.name ?? 'Home',
    address: overrides.address ?? '123 St',
    latitude: overrides.latitude ?? 40,
    longitude: overrides.longitude ?? 70,
    radiusMiles: overrides.radiusMiles ?? 5,
    isPrimary: overrides.isPrimary ?? false,
  });
}

describe('location routes', () => {
  let fastify: FastifyInstance;
  let locationService: any;
  let userPayload: AppTokenPayload;
  let principal: Principal;

  beforeEach(async () => {
    userPayload = createTokenPayload();

    principal = {
      authenticated: true,
      tenantId: userPayload.tenantId,
      userId: userPayload.userId,
    };

    locationService = {
      createLocation: vi.fn(),
      getLocationById: vi.fn(),
      getLocationsByUserId: vi.fn(),
      updateLocation: vi.fn(),
      deleteLocation: vi.fn(),
    };

    fastify = buildFastifyTestServer();
    const diContainer: PublicUsersAPIDIContainer = {
      userService: {} as any,
      otpService: {} as any,
      googleAuthService: {} as any,
      firebaseAuthService: {} as any,
      externalAuthService: {} as any,
      policiesService: {} as any,
      locationService,
      locationUpdateService: {} as any,
      registerUserUseCase: {} as any,
      cacheService: { disconnect: vi.fn() } as any,
      notificationSettingsService: {} as any,
      pushNotificationDeviceService: {} as any,
      authorizationService: {} as any,
      locationEventPublisher: {} as any,
    };
    fastify.decorate('diContainer', diContainer as any);
    fastify.decorateRequest('diContainer', { getter: () => diContainer } as any);
    fastify.decorateRequest('userPayload', { getter: () => userPayload });
    fastify.decorateRequest('principal', { getter: () => principal });

    fastify.register(locationRoutes, { prefix: '/user' });
    await fastify.ready();
  });

  describe('POST /user/locations', () => {
    it('creates a location (201)', async () => {
      const userIdUUID = userPayload.userId;
      const loc = buildLocation(userIdUUID);
      locationService.createLocation.mockResolvedValue(loc);

      const payload = {
        name: 'Home',
        address: '123 St',
        latitude: 40,
        longitude: 70,
        radiusMiles: 5,
        isPrimary: false,
      };

      const res = await fastify.inject({ method: 'POST', url: '/user/locations', payload });
      if (res.statusCode !== 201) console.error('POST /user/locations payload:', res.payload);
      expect(res.statusCode).toBe(201);

      // Ensure service called with enforced userId (not from client)
      expect(locationService.createLocation).toHaveBeenCalledTimes(1);
      const [[callArgs]] = locationService.createLocation.mock.calls as any;
      expect(callArgs.userId).toBeInstanceOf(UUID); // Domain UUID instance
      expect(callArgs.name).toBe('Home');

      const body = JSON.parse(res.payload);
      expect(body).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          attributes: expect.objectContaining({
            userId: userPayload.userId.attributes.value,
            name: 'Home',
            address: '123 St',
            latitude: 40,
            longitude: 70,
            radiusMiles: 5,
            isPrimary: false,
          }),
        }),
      );
    });

    it('validates required fields (400)', async () => {
      const res = await fastify.inject({ method: 'POST', url: '/user/locations', payload: {} });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('GET /user/locations', () => {
    it('returns a list of locations (200)', async () => {
      const u = userPayload.userId;
      const l1 = buildLocation(u, { name: 'Home' });
      const l2 = buildLocation(u, { name: 'Office', isPrimary: true });
      locationService.getLocationsByUserId.mockResolvedValue([l1, l2]);

      const res = await fastify.inject({ method: 'GET', url: '/user/locations' });
      if (res.statusCode !== 200) console.error('GET /user/locations payload:', res.payload);
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.payload);
      expect(body).toHaveLength(2);
      expect(body[0].attributes.name).toBe('Home');
      expect(body[1].attributes.isPrimary).toBe(true);
      expect(locationService.getLocationsByUserId).toHaveBeenCalledTimes(1);
    });

    it('returns empty array when service returns empty array', async () => {
      locationService.getLocationsByUserId.mockResolvedValue([]);
      const res = await fastify.inject({ method: 'GET', url: '/user/locations' });
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.payload);
      expect(body).toEqual([]);
    });

    it('returns empty array when service returns null', async () => {
      locationService.getLocationsByUserId.mockResolvedValue(null);
      const res = await fastify.inject({ method: 'GET', url: '/user/locations' });
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.payload);
      expect(body).toEqual([]);
    });
  });

  describe('PUT /user/locations/:id', () => {
    it('updates a location (200)', async () => {
      const u = userPayload.userId;
      const existing = buildLocation(u, { name: 'Old' });
      // simulate updated entity by mutating attributes (domain methods could also be used)
      (existing as any).attributes.name = 'New';
      (existing as any).attributes.isPrimary = true;
      locationService.updateLocation.mockResolvedValue(existing);

      const res = await fastify.inject({
        method: 'PUT',
        url: `/user/locations/${existing.id.attributes.value}`,
        payload: { name: 'New', isPrimary: true },
      });
      if (res.statusCode !== 200) console.error('PUT /user/locations/:id payload:', res.payload);
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.payload);
      expect(body.attributes.name).toBe('New');
      expect(locationService.updateLocation).toHaveBeenCalledTimes(1);
    });
  });

  describe('DELETE /user/locations/:id', () => {
    it('deletes a location (200)', async () => {
      locationService.deleteLocation.mockResolvedValue(true);
      const id = new UUID();
      const res = await fastify.inject({
        method: 'DELETE',
        url: `/user/locations/${id.attributes.value}`,
      });
      if (res.statusCode !== 200) console.error('DELETE /user/locations/:id payload:', res.payload);
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.payload);
      expect(body).toEqual({ success: true });
      expect(locationService.deleteLocation).toHaveBeenCalledTimes(1);
    });
  });
});
