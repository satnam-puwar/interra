import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildFastifyTestServer } from '../../../tests/server-factory';
import { buildAlwaysTrueAuthorizationService } from '@intterra/authz';
import { fastifyAuthz } from '@intterra/http';
import { createStationRoute } from './create-station.route';
import {
  buildMockMediator,
  createMockStation,
  tenant1Id,
  user1Id,
  validPayloadWithAddress,
  validPayloadWithCoords,
} from '../../../tests/fixtures';
import { UUID } from '@intterra/shared-domain/value-objects';

// We'll inject an authenticated payload into request.userPayload in tests (same pattern as other route specs)

describe('Create Station Route', () => {
  let fastify: FastifyInstance;

  beforeEach(() => {
    fastify = buildFastifyTestServer();

    // simulate an authenticated user by attaching a user payload to the request
    fastify.addHook('preHandler', async (request, _) => {
      // minimal token payload used by middleware/handlers
      request.userPayload = {
        sessionId: crypto.randomUUID(),
        userId: user1Id,
        tenantId: tenant1Id,
        externalAuthUserId: crypto.randomUUID(),
        iat: Math.floor(Date.now() / 1000),
        roles: ['administrator'],
      } as any;
    });

    // register authorization middleware with an always-true service for tests
    fastify.register(fastifyAuthz, { authorizationService: buildAlwaysTrueAuthorizationService() });
  });

  it('creates a station when latitude and longitude are provided', async () => {
    const station = createMockStation({ latitude: 34.05, longitude: -118.25 });
    const mockMediator = buildMockMediator(station);

    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const response = await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: {
        'x-tenant-id': tenant1Id.attributes.value,
      },
      payload: validPayloadWithCoords,
    });

    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body).toHaveProperty('id');
    expect(body.attributes.latitude).toBe(34.05);
    expect(body.attributes.longitude).toBe(-118.25);
    expect(vi.mocked(mockMediator.execute)).toHaveBeenCalledTimes(1);
  });

  it('creates a station when a full address is provided', async () => {
    const station = createMockStation({ address1: '123 Main St', city: 'Los Angeles' });
    const mockMediator = buildMockMediator(station);

    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const response = await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: {
        'x-tenant-id': tenant1Id.attributes.value,
      },
      payload: validPayloadWithAddress,
    });

    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body).toHaveProperty('id');
    expect(body.attributes.address1).toBe('123 Main St');
    expect(vi.mocked(mockMediator.execute)).toHaveBeenCalledTimes(1);
  });

  it('returns 400 when neither coords nor full address provided', async () => {
    const mockMediator = buildMockMediator();
    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      name: 'Bad Station',
      agencyId: new UUID().attributes.value,
    };

    const response = await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: {
        'x-tenant-id': tenant1Id.attributes.value,
      },
      payload,
    });

    expect(response.statusCode).toBe(400);
    expect(vi.mocked(mockMediator.execute)).not.toHaveBeenCalled();
  });

  it('returns 400 when only one coordinate is provided', async () => {
    const mockMediator = buildMockMediator();
    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      name: 'Bad Station',
      agencyId: new UUID().attributes.value,
      latitude: 10,
    };

    const response = await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: {
        'x-tenant-id': tenant1Id.attributes.value,
      },
      payload,
    });

    expect(response.statusCode).toBe(400);
    expect(vi.mocked(mockMediator.execute)).not.toHaveBeenCalled();
  });

  it('returns 400 when latitude is out of range', async () => {
    const mockMediator = buildMockMediator();
    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      name: 'Bad Station',
      agencyId: new UUID().attributes.value,
      latitude: 100, // invalid
      longitude: 0,
    };

    const response = await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: {
        'x-tenant-id': tenant1Id.attributes.value,
      },
      payload,
    });

    expect(response.statusCode).toBe(400);
    expect(vi.mocked(mockMediator.execute)).not.toHaveBeenCalled();
  });

  it('returns 400 when longitude is out of range', async () => {
    const mockMediator = buildMockMediator();
    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      name: 'Bad Station',
      agencyId: new UUID().attributes.value,
      latitude: 10,
      longitude: 200, // invalid
    };

    const response = await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: {
        'x-tenant-id': tenant1Id.attributes.value,
      },
      payload,
    });

    expect(response.statusCode).toBe(400);
    expect(vi.mocked(mockMediator.execute)).not.toHaveBeenCalled();
  });

  it('returns 400 when latitude/longitude are not numbers', async () => {
    const mockMediator = buildMockMediator();
    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      name: 'Bad Station',
      agencyId: new UUID().attributes.value,
      latitude: 'not-a-number',
      longitude: 'also-not-a-number',
    } as any;

    const response = await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: {
        'x-tenant-id': tenant1Id.attributes.value,
      },
      payload,
    });

    expect(response.statusCode).toBe(400);
    expect(vi.mocked(mockMediator.execute)).not.toHaveBeenCalled();
  });

  it('returns 401 when no authenticated payload is attached', async () => {
    // build a fresh server without injecting userPayload to simulate an unauthenticated request
    const fastifyNoAuth = buildFastifyTestServer();
    fastifyNoAuth.register(fastifyAuthz, { authorizationService: buildAlwaysTrueAuthorizationService() });

    const mockMediator = buildMockMediator();
    fastifyNoAuth.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastifyNoAuth.ready();

    const response = await fastifyNoAuth.inject({
      method: 'POST',
      url: '/stations',
      headers: {
        'x-tenant-id': tenant1Id.attributes.value,
      },
      payload: validPayloadWithCoords,
    });

    expect(response.statusCode).toBe(401);
    expect(vi.mocked(mockMediator.execute)).not.toHaveBeenCalled();
    await fastifyNoAuth.close();
  });

  it('accepts latitude/longitude provided as strings', async () => {
    const station = createMockStation({ latitude: 34.05, longitude: -118.25 });
    const mockMediator = buildMockMediator(station);

    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      ...validPayloadWithCoords,
      latitude: '34.05',
      longitude: '-118.25',
    } as any;

    const response = await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: { 'x-tenant-id': tenant1Id.attributes.value },
      payload,
    });

    // Numeric strings are accepted (handler coerces to Number) and should succeed
    expect(response.statusCode).toBe(201);
    expect(vi.mocked(mockMediator.execute)).toHaveBeenCalledTimes(1);
  });

  it('accepts both coords and full address (coords take precedence)', async () => {
    const station = createMockStation({ latitude: 1, longitude: 2 });
    const mockMediator = buildMockMediator(station);

    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      ...validPayloadWithCoords,
      ...validPayloadWithAddress,
    } as any;

    const response = await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: { 'x-tenant-id': tenant1Id.attributes.value },
      payload,
    });

    expect(response.statusCode).toBe(201);
    expect(vi.mocked(mockMediator.execute)).toHaveBeenCalledTimes(1);
  });

  it('rejects when address fields are present but only whitespace', async () => {
    const mockMediator = buildMockMediator();

    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      name: 'Whitespace Address',
      agencyId: new UUID().attributes.value,
      address1: '   ',
      city: ' ',
      state: '',
      postalCode: '   ',
      country: ' ',
    } as any;

    const response = await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: { 'x-tenant-id': tenant1Id.attributes.value },
      payload,
    });

    expect(response.statusCode).toBe(400);
    expect(vi.mocked(mockMediator.execute)).not.toHaveBeenCalled();
  });

  it('accepts a valid jurisdictionLevel1Id and calls mediator', async () => {
    const station = createMockStation();
    const mockMediator = buildMockMediator(station);

    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      ...validPayloadWithAddress,
      jurisdictionLevel1Id: new UUID().attributes.value,
    } as any;

    const response = await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: { 'x-tenant-id': tenant1Id.attributes.value },
      payload,
    });

    expect(response.statusCode).toBe(201);
    expect(vi.mocked(mockMediator.execute)).toHaveBeenCalledTimes(1);
  });

  it('parses startDate string and passes through to mediator', async () => {
    const station = createMockStation();
    const mockMediator = buildMockMediator(station);

    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      ...validPayloadWithAddress,
      startDate: '2020-01-01T00:00:00.000Z',
    } as any;

    const response = await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: { 'x-tenant-id': tenant1Id.attributes.value },
      payload,
    });

    expect(response.statusCode).toBe(201);
    expect(vi.mocked(mockMediator.execute)).toHaveBeenCalledTimes(1);
  });
});
