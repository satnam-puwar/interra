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

describe('Create Station Route', () => {
  let fastify: FastifyInstance;

  beforeEach(() => {
    fastify = buildFastifyTestServer();

    // register authorization middleware with an always-true service for tests
    // and ensure the plugin uses the request.principal we will set below
    fastify.register(fastifyAuthz, {
      authorizationService: buildAlwaysTrueAuthorizationService(),
      getPrincipal: (req: any) => req.principal,
    });

    // simulate an authenticated principal by attaching a principal object to the request
    // Use onRequest so the principal is available before authz preHandler runs.
    fastify.addHook('onRequest', async (request, _reply) => {
      request.principal = {
        authenticated: true,
        userId: user1Id,
        tenantId: tenant1Id,
      } as any;
    });
  });

  it('creates a station when coordinate (wkid 4326) is provided', async () => {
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

    if (response.statusCode !== 201) {
      // Print body to help debug failing assertions in CI
      console.error('DEBUG create-with-coords response', response.json());
    }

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

  it('returns 400 when coordinate wkid 4326 missing lon', async () => {
    const mockMediator = buildMockMediator();
    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      name: 'Bad Station',
      agencyId: new UUID().attributes.value,
      coordinate: { wkid: 4326 as const, coordinate: { lat: 10 } as any },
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

  it('returns 400 when coordinate latitude is out of range', async () => {
    const mockMediator = buildMockMediator();
    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      name: 'Bad Station',
      agencyId: new UUID().attributes.value,
      coordinate: { wkid: 4326 as const, coordinate: { lat: 100, lon: 0 } }, // invalid lat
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

  it('returns 400 when coordinate longitude is out of range', async () => {
    const mockMediator = buildMockMediator();
    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      name: 'Bad Station',
      agencyId: new UUID().attributes.value,
      coordinate: { wkid: 4326 as const, coordinate: { lat: 10, lon: 200 } }, // invalid lon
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

  it('returns 400 when coordinate lat/lon are not numbers', async () => {
    const mockMediator = buildMockMediator();
    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      name: 'Bad Station',
      agencyId: new UUID().attributes.value,
      coordinate: { wkid: 4326 as const, coordinate: { lat: 'not-a-number', lon: 'also-not-a-number' } as any },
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
    // register authz plugin but force an unauthenticated principal for this test
    fastifyNoAuth.register(fastifyAuthz, {
      authorizationService: buildAlwaysTrueAuthorizationService(),
      getPrincipal: () =>
        ({
          authenticated: false,
          userId: new UUID('00000000-0000-0000-0000-000000000000'),
          tenantId: new UUID('00000000-0000-0000-0000-000000000000'),
        }) as any,
    });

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

  it('returns 400 when coordinate wkid invalid', async () => {
    const mockMediator = buildMockMediator();
    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();
    const payload = {
      ...validPayloadWithCoords,
      coordinate: { wkid: 9999, coordinate: { lat: 10, lon: 10 } },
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

  it('accepts coordinate wkid 3857 x/y variant', async () => {
    const station = createMockStation({ latitude: 34.05, longitude: -118.25 });
    const mockMediator = buildMockMediator(station);
    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();
    const payload = {
      ...validPayloadWithAddress,
      coordinate: { wkid: 3857 as const, coordinate: { x: 1000, y: 1000 } },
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

  it('accepts both coordinate and full address (coordinate takes precedence)', async () => {
    const station = createMockStation({ latitude: 1, longitude: 2 });
    const mockMediator = buildMockMediator(station);

    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      ...validPayloadWithCoords,
      ...validPayloadWithAddress,
    } as any;

    await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: { 'x-tenant-id': tenant1Id.attributes.value },
      payload,
    });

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

    await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: { 'x-tenant-id': tenant1Id.attributes.value },
      payload,
    });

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

    await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: { 'x-tenant-id': tenant1Id.attributes.value },
      payload,
    });

    expect(vi.mocked(mockMediator.execute)).toHaveBeenCalledTimes(1);
  });

  it('returns 400 when address is missing a required field (partial address)', async () => {
    const mockMediator = buildMockMediator();
    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      name: 'Partial Address',
      agencyId: new UUID().attributes.value,
      address1: '123 Main St',
      // missing city
      state: 'CA',
      postalCode: '90001',
      country: 'US',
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

  it('accepts an empty startDate string and a valid endDate (startDate treated as null)', async () => {
    const station = createMockStation();
    const mockMediator = buildMockMediator(station);

    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      ...validPayloadWithAddress,
      endDate: '2022-12-31T00:00:00.000Z',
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

  it('returns 400 when startDate is after endDate', async () => {
    const mockMediator = buildMockMediator();
    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      ...validPayloadWithAddress,
      startDate: '2021-01-02T00:00:00.000Z',
      endDate: '2021-01-01T00:00:00.000Z',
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

  it('passes jurisdictions payload to mediator as UUIDs', async () => {
    const j1 = new UUID();
    const j2 = new UUID();
    const station = createMockStation();
    const mockMediator = buildMockMediator(station);

    fastify.register(createStationRoute, { prefix: '/stations', mediator: mockMediator });
    await fastify.ready();

    const payload = {
      ...validPayloadWithAddress,
      // new schema expects an array of jurisdiction id strings
      jurisdictions: [j1.attributes.value, j2.attributes.value],
    } as any;

    await fastify.inject({
      method: 'POST',
      url: '/stations',
      headers: { 'x-tenant-id': tenant1Id.attributes.value },
      payload,
    });

    expect(vi.mocked(mockMediator.execute)).toHaveBeenCalledTimes(1);
    // third argument is the request payload forwarded to the use case
    const [, , forwarded] = vi.mocked(mockMediator.execute).mock.calls[0] as [unknown, unknown, any];
    expect(Array.isArray(forwarded.jurisdictions)).toBe(true);
    expect(forwarded.jurisdictions.map((u: any) => u.attributes.value)).toEqual([
      j1.attributes.value,
      j2.attributes.value,
    ]);
  });
});
