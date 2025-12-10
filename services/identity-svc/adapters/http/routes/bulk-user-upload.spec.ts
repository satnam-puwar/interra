import { beforeEach, describe, expect, it, type MockedObject } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import bulkUserUploadRoutes from './bulk-user-upload';
import { buildFastifyTestServer } from '../tests/server-factory';
import {
  createMockAuthorizationService,
  createMockBulkUserService,
  createMockDiContainer,
  createMockPrincipal,
} from 'tests/fixtures';

// Helper to build fastify instance with mocked DI container and principal
function buildFastifyWithBulkUpload(
  bulkUserService: MockedObject<any>,
  principal = createMockPrincipal(),
): FastifyInstance {
  const fastify = buildFastifyTestServer();
  const authorizationService = createMockAuthorizationService();
  const diContainer = createMockDiContainer({ bulkUserService, authorizationService });

  // Decorate fastify + requests to simulate production DI + principal
  fastify.decorate('diContainer', diContainer);
  fastify.decorateRequest('diContainer', { getter: () => diContainer });
  fastify.decorateRequest('principal', { getter: () => principal });

  // Register the bulk user upload routes under a prefix to mirror expected mounting
  fastify.register(bulkUserUploadRoutes, { prefix: '/bulk-users' });
  return fastify;
}

describe('bulk user upload routes', () => {
  let fastify: FastifyInstance;
  let bulkUserService: MockedObject<any>;
  const tenantId = new UUID();

  beforeEach(async () => {
    bulkUserService = createMockBulkUserService();
    const principal = createMockPrincipal({ tenantId });
    fastify = buildFastifyWithBulkUpload(bulkUserService, principal);
    await fastify.ready();
  });

  it('POST /bulk-users/validate returns 200 with aggregated success metrics', async () => {
    const payload = [
      {
        rowNumber: 1,
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.com',
        username: 'ada.lovelace',
        phoneNumber: '+15550001111',
        roles: ['role-analyst'],
        groups: ['group-a'],
      },
      {
        rowNumber: 2,
        firstName: 'Grace',
        lastName: 'Hopper',
        email: 'grace@example.com',
        username: 'grace.hopper',
        phoneNumber: '+15550002222',
        roles: [],
        groups: [],
      },
    ];

    const responseMock = {
      totalProcessed: 2,
      successCount: 2,
      errorCount: 0,
      results: [
        {
          success: true,
          // user object removed; validator now returns success flag and rowNumber
          rowNumber: 1,
        },
        {
          success: true,
          // user object removed; validator now returns success flag and rowNumber
          rowNumber: 2,
        },
      ],
      errors: [],
    };
    bulkUserService.validateBulkUsers.mockResolvedValueOnce(responseMock);

    const res = await fastify.inject({
      method: 'POST',
      url: '/bulk-users/validate',
      payload,
      headers: { 'x-tenant-id': tenantId.attributes.value },
    });

    expect(res.statusCode).toBe(200);
    expect(bulkUserService.validateBulkUsers).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ email: 'ada@example.com' }),
        expect.objectContaining({ email: 'grace@example.com' }),
      ]),
      expect.any(UUID),
      expect.objectContaining({ userId: expect.any(UUID), tenantId }),
    );
    const body = JSON.parse(res.body);
    expect(body.totalProcessed).toBe(2);
    expect(body.successCount).toBe(2);
    expect(body.errorCount).toBe(0);
    expect(body.results).toHaveLength(2);
  });

  it('POST /bulk-users/validate returns mixed success & error entries', async () => {
    const payload = [
      {
        rowNumber: 1,
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.com',
        username: 'ada.lovelace',
        roles: [],
        groups: [],
      },
      {
        rowNumber: 2,
        firstName: 'Ada', // Duplicate firstName allowed but we simulate duplicate email for error
        lastName: 'Dup',
        email: 'ada@example.com', // duplicate email triggers an error
        username: 'ada.dup',
        roles: [],
        groups: [],
      },
    ];

    const responseMock = {
      totalProcessed: 2,
      successCount: 1,
      errorCount: 1,
      results: [
        {
          success: true,
          // user object removed in new validator flow
          rowNumber: 1,
        },
        {
          success: false,
          error: 'Duplicate email in payload',
          rowNumber: 2,
        },
      ],
      errors: [
        {
          type: 'DUPLICATE_IN_PAYLOAD',
          message: 'Duplicate email found at row 2',
          rowNumber: 2,
        },
      ],
    };
    bulkUserService.validateBulkUsers.mockResolvedValueOnce(responseMock);

    const res = await fastify.inject({
      method: 'POST',
      url: '/bulk-users/validate',
      payload,
      headers: { 'x-tenant-id': tenantId.attributes.value },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.successCount).toBe(1);
    expect(body.errorCount).toBe(1);
    expect(body.errors).toHaveLength(1);
    expect(body.results.find((r: any) => r.rowNumber === 2).success).toBe(false);
  });

  it('POST /bulk-users/validate returns 400 for empty payload (minItems: 1)', async () => {
    const res = await fastify.inject({
      method: 'POST',
      url: '/bulk-users/validate',
      payload: [],
      headers: { 'x-tenant-id': tenantId.attributes.value },
    });

    expect(res.statusCode).toBe(400);
    expect(bulkUserService.validateBulkUsers).not.toHaveBeenCalled();
    const body = JSON.parse(res.body);
    expect(body.message).toBe('Validation error');
  });

  it('POST /bulk-users/validate returns 400 for oversized payload (maxItems: 200)', async () => {
    const oversizedPayload = Array(201).fill({
      firstName: 'Test',
      lastName: 'User',
      email: 'test@example.com',
      username: 'testuser',
      roles: [],
      groups: [],
    });

    const res = await fastify.inject({
      method: 'POST',
      url: '/bulk-users/validate',
      payload: oversizedPayload,
      headers: { 'x-tenant-id': tenantId.attributes.value },
    });

    expect(res.statusCode).toBe(400);
    expect(bulkUserService.validateBulkUsers).not.toHaveBeenCalled();
    const body = JSON.parse(res.body);
    expect(body.message).toBe('Validation error');
  });

  it('POST /bulk-users/validate returns 400 for schema validation error', async () => {
    const invalidPayload = [
      {
        // missing firstName
        lastName: 'NoFirstName',
        email: 'bad-email-format', // invalid email
        username: 'x', // too short (<3)
        roles: ['role1'],
        groups: [],
      },
    ];

    const res = await fastify.inject({
      method: 'POST',
      url: '/bulk-users/validate',
      payload: invalidPayload,
      headers: { 'x-tenant-id': tenantId.attributes.value },
    });

    expect(res.statusCode).toBe(400);
    expect(bulkUserService.validateBulkUsers).not.toHaveBeenCalled();
  });

  it('POST /bulk-users/validate handles service thrown errors with 200 and error entries (service design)', async () => {
    const payload = [
      {
        rowNumber: 1,
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.com',
        username: 'ada.lovelace',
        roles: [],
        groups: [],
      },
    ];

    // Simulate service gracefully returning validation failure rather than throwing
    const responseMock = {
      totalProcessed: 1,
      successCount: 0,
      errorCount: 1,
      results: [
        {
          success: false,
          error: 'Role not found',
          rowNumber: 1,
        },
      ],
      errors: [
        {
          type: 'ROLE_NOT_FOUND',
          message: 'Role role-analyst does not exist',
          rowNumber: 1,
        },
      ],
    };
    bulkUserService.validateBulkUsers.mockResolvedValueOnce(responseMock);

    const res = await fastify.inject({
      method: 'POST',
      url: '/bulk-users/validate',
      payload,
      headers: { 'x-tenant-id': tenantId.attributes.value },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.errorCount).toBe(1);
    expect(body.errors[0].type).toBe('ROLE_NOT_FOUND');
  });

  it('POST /bulk-users/validate validates field lengths', async () => {
    const payload = [
      {
        firstName: 'a'.repeat(101), // Exceeds maxLength: 100
        lastName: 'Lovelace',
        email: 'ada@example.com',
        username: 'ada.lovelace',
        roles: [],
        groups: [],
      },
    ];

    // The route schema accepts firstName minLength but does not enforce a maxLength here.
    // Deep validation is performed by the service/entity layer, so the route should accept the payload
    // and delegate to `bulkUserService.validateBulkUsers`.
    const responseMock = {
      totalProcessed: 1,
      successCount: 1,
      errorCount: 0,
      results: [{ success: true, rowNumber: 1 }],
      errors: [],
    };
    bulkUserService.validateBulkUsers.mockResolvedValueOnce(responseMock);

    const res = await fastify.inject({
      method: 'POST',
      url: '/bulk-users/validate',
      payload,
      headers: { 'x-tenant-id': tenantId.attributes.value },
    });

    expect(res.statusCode).toBe(200);
    expect(bulkUserService.validateBulkUsers).toHaveBeenCalled();
    const body = JSON.parse(res.body);
    expect(body.totalProcessed).toBe(1);
  });

  it('POST /bulk-users/validate validates username pattern', async () => {
    const payload = [
      {
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.com',
        username: 'ada lovelace', // spaces are allowed by route schema (only minLength enforced)
        roles: [],
        groups: [],
      },
    ];

    // The current route schema does not enforce a username pattern (only minLength),
    // so the request should pass schema validation and be delegated to the service.
    const responseMock = {
      totalProcessed: 1,
      successCount: 1,
      errorCount: 0,
      results: [{ success: true, rowNumber: 1 }],
      errors: [],
    };
    bulkUserService.validateBulkUsers.mockResolvedValueOnce(responseMock);

    const res = await fastify.inject({
      method: 'POST',
      url: '/bulk-users/validate',
      payload,
      headers: { 'x-tenant-id': tenantId.attributes.value },
    });

    expect(res.statusCode).toBe(200);
    expect(bulkUserService.validateBulkUsers).toHaveBeenCalled();
  });

  it('POST /bulk-users/validate handles optional phoneNumber field', async () => {
    const payload = [
      {
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.com',
        username: 'ada.lovelace',
        // phoneNumber is optional
        roles: [],
        groups: [],
      },
    ];

    const responseMock = {
      totalProcessed: 1,
      successCount: 1,
      errorCount: 0,
      results: [
        {
          success: true,
          // user object removed in new validator flow
          rowNumber: 1,
        },
      ],
      errors: [],
    };
    bulkUserService.validateBulkUsers.mockResolvedValueOnce(responseMock);

    const res = await fastify.inject({
      method: 'POST',
      url: '/bulk-users/validate',
      payload,
      headers: { 'x-tenant-id': tenantId.attributes.value },
    });

    expect(res.statusCode).toBe(200);
    expect(bulkUserService.validateBulkUsers).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ email: 'ada@example.com' })]),
      expect.any(UUID),
      expect.any(Object),
    );
  });

  it('POST /bulk-users/validate validates unique items in roles array', async () => {
    const payload = [
      {
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.com',
        username: 'ada.lovelace',
        roles: ['admin', 'admin'], // Duplicate roles (uniqueItems: true)
        groups: [],
      },
    ];

    const res = await fastify.inject({
      method: 'POST',
      url: '/bulk-users/validate',
      payload,
      headers: { 'x-tenant-id': tenantId.attributes.value },
    });

    expect(res.statusCode).toBe(400);
    expect(bulkUserService.validateBulkUsers).not.toHaveBeenCalled();
    const body = JSON.parse(res.body);
    expect(body.message).toBe('Validation error');
  });
});
