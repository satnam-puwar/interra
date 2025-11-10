import type { Principal } from '@intterra/authz';
import type { EventContext } from '@intterra/event-log';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyRequest } from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { extractCtxFromRequest, extractEventPublishContext } from './fastify-helpers';

// System UUID value - should match the one in fastify-helpers.ts
const SYSTEM_UUID_VALUE = '00000000-0000-0000-0000-000000000000';
const SYSTEM_UUID = new UUID(SYSTEM_UUID_VALUE);
const SERVICE_NAME = 'test-svc';

describe('Fastify Helpers', () => {
  let userId: UUID;
  let tenantId: UUID;

  beforeEach(() => {
    userId = new UUID();
    tenantId = new UUID();
  });

  describe('extractEventPublishContext', () => {
    it('should extract basic context from authenticated request', () => {
      const mockRequest = {
        principal: { userId },
        resolvedTenantId: tenantId,
        ip: '192.168.1.100',
        headers: {},
      } as FastifyRequest & {
        principal: { userId: UUID };
        resolvedTenantId: UUID;
      };

      const context = extractEventPublishContext(mockRequest, 'identity-svc');

      expect(context.userId).toBe(userId);
      expect(context.tenantId).toBe(tenantId);
      expect(context.service).toBe('identity-svc');
      expect(context.ipAddress).toBe('192.168.1.100');
      expect(context.correlationId).toBeUndefined();
      expect(context.sessionId).toBeUndefined();
      expect(context.userAgent).toBeUndefined();
    });

    it('should extract all optional fields when present', () => {
      const userId = new UUID();
      const tenantId = new UUID();

      const mockRequest = {
        principal: { userId },
        resolvedTenantId: tenantId,
        session: { id: 'session-123' },
        ip: '10.0.0.1',
        headers: {
          'x-correlation-id': 'corr-abc-123',
          'user-agent': 'Mozilla/5.0 (Test Browser)',
        },
      } as unknown as FastifyRequest & {
        principal: { userId: UUID };
        resolvedTenantId: UUID;
        session: { id: string };
      };

      const context = extractEventPublishContext(mockRequest, 'incident-svc');

      expect(context.userId).toBe(userId);
      expect(context.tenantId).toBe(tenantId);
      expect(context.service).toBe('incident-svc');
      expect(context.ipAddress).toBe('10.0.0.1');
      expect(context.correlationId).toBe('corr-abc-123');
      expect(context.sessionId).toBe('session-123');
      expect(context.userAgent).toBe('Mozilla/5.0 (Test Browser)');
    });

    it('should default to "SYSTEM_UUID" when principal is missing', () => {
      const mockRequest = {
        ip: '127.0.0.1',
        headers: {},
      } as FastifyRequest;

      const context = extractEventPublishContext(mockRequest, 'test-svc');

      expect(context.userId).toStrictEqual(SYSTEM_UUID);
      expect(context.tenantId).toStrictEqual(SYSTEM_UUID);
      expect(context.service).toBe('test-svc');
      expect(context.ipAddress).toBe('127.0.0.1');
    });

    it('should default to "system" when resolvedTenantId is missing', () => {
      const userId = new UUID();

      const mockRequest = {
        principal: { userId },
        ip: '127.0.0.1',
        headers: {},
      } as FastifyRequest & {
        principal: { userId: UUID };
      };

      const context = extractEventPublishContext(mockRequest, 'test-svc');

      expect(context.userId).toBe(userId);
      expect(context.tenantId).toStrictEqual(SYSTEM_UUID);
    });

    it('should handle missing correlation ID header', () => {
      const userId = new UUID();
      const tenantId = new UUID();

      const mockRequest = {
        principal: { userId },
        resolvedTenantId: tenantId,
        ip: '192.168.1.1',
        headers: {
          'user-agent': 'Test Agent',
        },
      } as unknown as FastifyRequest & {
        principal: { userId: UUID };
        resolvedTenantId: UUID;
      };

      const context = extractEventPublishContext(mockRequest, 'test-svc');

      expect(context.correlationId).toBeUndefined();
      expect(context.userAgent).toBe('Test Agent');
    });

    it('should handle missing user-agent header', () => {
      const userId = new UUID();
      const tenantId = new UUID();

      const mockRequest = {
        principal: { userId },
        resolvedTenantId: tenantId,
        ip: '192.168.1.1',
        headers: {
          'x-correlation-id': 'corr-123',
        },
      } as unknown as FastifyRequest & {
        principal: { userId: UUID };
        resolvedTenantId: UUID;
      };

      const context = extractEventPublishContext(mockRequest, 'test-svc');

      expect(context.correlationId).toBe('corr-123');
      expect(context.userAgent).toBeUndefined();
    });

    it('should handle missing session', () => {
      const userId = new UUID();
      const tenantId = new UUID();

      const mockRequest = {
        principal: { userId },
        resolvedTenantId: tenantId,
        ip: '192.168.1.1',
        headers: {},
      } as FastifyRequest & {
        principal: { userId: UUID };
        resolvedTenantId: UUID;
      };

      const context = extractEventPublishContext(mockRequest, 'test-svc');

      expect(context.sessionId).toBeUndefined();
    });

    it('should handle different service names', () => {
      const userId = new UUID();
      const tenantId = new UUID();

      const mockRequest = {
        principal: { userId },
        resolvedTenantId: tenantId,
        ip: '192.168.1.1',
        headers: {},
      } as FastifyRequest & {
        principal: { userId: UUID };
        resolvedTenantId: UUID;
      };

      const context1 = extractEventPublishContext(mockRequest, 'identity-svc');
      expect(context1.service).toBe('identity-svc');

      const context2 = extractEventPublishContext(mockRequest, 'incident-svc');
      expect(context2.service).toBe('incident-svc');

      const context3 = extractEventPublishContext(mockRequest, 'attachment-svc');
      expect(context3.service).toBe('attachment-svc');
    });

    it('should return context with correct type structure', () => {
      const userId = new UUID();
      const tenantId = new UUID();

      const mockRequest = {
        principal: { userId },
        resolvedTenantId: tenantId,
        session: { id: 'sess-456' },
        ip: '172.16.0.1',
        headers: {
          'x-correlation-id': 'corr-789',
          'user-agent': 'Custom Agent/1.0',
        },
      } as unknown as FastifyRequest & {
        principal: { userId: UUID };
        resolvedTenantId: UUID;
        session: { id: string };
      };

      const context: EventContext = extractEventPublishContext(mockRequest, 'test-svc');

      // Verify type structure
      expect(context.userId).toBeInstanceOf(UUID);
      expect(context.tenantId).toBeInstanceOf(UUID);
      expect(typeof context.service).toBe('string');
      expect(typeof context.ipAddress).toBe('string');
      expect(typeof context.correlationId).toBe('string');
      expect(typeof context.sessionId).toBe('string');
      expect(typeof context.userAgent).toBe('string');

      // Verify UUID values can be extracted
      expect(context.userId).toStrictEqual(userId);
      expect(context.tenantId).toStrictEqual(tenantId);

      // Verify no occurredAt is set (should be handled by buildEvent)
      expect(context.occurredAt).toBeUndefined();
    });

    it('should handle IPv6 addresses', () => {
      const userId = new UUID();
      const tenantId = new UUID();

      const mockRequest = {
        principal: { userId },
        resolvedTenantId: tenantId,
        ip: '2001:0db8:85a3:0000:0000:8a2e:0370:7334',
        headers: {},
      } as FastifyRequest & {
        principal: { userId: UUID };
        resolvedTenantId: UUID;
      };

      const context = extractEventPublishContext(mockRequest, 'test-svc');

      expect(context.ipAddress).toBe('2001:0db8:85a3:0000:0000:8a2e:0370:7334');
    });

    it('should handle localhost IP', () => {
      const userId = new UUID();
      const tenantId = new UUID();

      const mockRequest = {
        principal: { userId },
        resolvedTenantId: tenantId,
        ip: '127.0.0.1',
        headers: {},
      } as FastifyRequest & {
        principal: { userId: UUID };
        resolvedTenantId: UUID;
      };

      const context = extractEventPublishContext(mockRequest, 'test-svc');

      expect(context.ipAddress).toBe('127.0.0.1');
    });

    it('should not include undefined optional fields in returned object', () => {
      const userId = new UUID();
      const tenantId = new UUID();

      const mockRequest = {
        principal: { userId },
        resolvedTenantId: tenantId,
        ip: '192.168.1.1',
        headers: {},
      } as FastifyRequest & {
        principal: { userId: UUID };
        resolvedTenantId: UUID;
      };

      const context = extractEventPublishContext(mockRequest, 'test-svc');

      // Should not have these keys at all when undefined
      expect('correlationId' in context).toBe(false);
      expect('sessionId' in context).toBe(false);
      expect('userAgent' in context).toBe(false);
      expect('occurredAt' in context).toBe(false);
    });

    it('should handle empty string headers gracefully', () => {
      const userId = new UUID();
      const tenantId = new UUID();

      const mockRequest = {
        principal: { userId },
        resolvedTenantId: tenantId,
        ip: '192.168.1.1',
        headers: {
          'x-correlation-id': '',
          'user-agent': '',
        },
      } as unknown as FastifyRequest & {
        principal: { userId: UUID };
        resolvedTenantId: UUID;
      };

      const context = extractEventPublishContext(mockRequest, 'test-svc');

      // Empty strings should still be set (not undefined)
      expect(context.correlationId).toBe('');
      expect(context.userAgent).toBe('');
    });
  });

  describe('extractCtxFromRequest', () => {
    let mockRequest: Partial<FastifyRequest>;
    let mockPrincipal: Principal;

    beforeEach(() => {
      mockPrincipal = {
        userId: new UUID('550e8400-e29b-41d4-a716-446655440000'),
        tenantId: new UUID('660e8400-e29b-41d4-a716-446655440000'),
        authenticated: true,
      };

      mockRequest = {
        principal: mockPrincipal,
        log: {
          warn: vi.fn(),
          info: vi.fn(),
          error: vi.fn(),
          trace: vi.fn(),
        } as unknown as FastifyRequest['log'],
        headers: {}, // Ensure headers is always defined
      };
    });

    it('should extract IdentityContext from request.principal', () => {
      const ctx = extractCtxFromRequest(mockRequest as FastifyRequest, SERVICE_NAME);

      expect(ctx.principal).toBe(mockPrincipal);
      expect(ctx.principal.userId.attributes.value).toBe('550e8400-e29b-41d4-a716-446655440000');
    });

    it('should extract LoggingContext from request.log', () => {
      const ctx = extractCtxFromRequest(mockRequest as FastifyRequest, SERVICE_NAME);

      expect(ctx.logger).toBeDefined();
      expect(ctx.logger.warn).toBeTypeOf('function');
      expect(ctx.logger.info).toBeTypeOf('function');
      expect(ctx.logger.error).toBeTypeOf('function');
      expect(ctx.logger.trace).toBeTypeOf('function');
    });

    it('should wrap Fastify Pino logger methods', () => {
      const ctx = extractCtxFromRequest(mockRequest as FastifyRequest, SERVICE_NAME);

      ctx.logger.warn('Test warning', { extra: 'data' });
      expect(mockRequest.log?.warn).toHaveBeenCalledWith({ args: [{ extra: 'data' }] }, 'Test warning');

      ctx.logger.info('Test info');
      expect(mockRequest.log?.info).toHaveBeenCalledWith({ args: [] }, 'Test info');

      ctx.logger.error('Test error', 'arg1', 'arg2');
      expect(mockRequest.log?.error).toHaveBeenCalledWith({ args: ['arg1', 'arg2'] }, 'Test error');

      ctx.logger.trace('Test trace');
      expect(mockRequest.log?.trace).toHaveBeenCalledWith({ args: [] }, 'Test trace');
    });

    it('should return a complete Ctx object', () => {
      const ctx = extractCtxFromRequest(mockRequest as FastifyRequest, SERVICE_NAME);

      expect(ctx).toHaveProperty('principal');
      expect(ctx).toHaveProperty('logger');
      expect(ctx).toHaveProperty('resolvedTenantId');
    });

    it('should extract resolvedTenantId from request', () => {
      const resolvedTenantId = new UUID('770e8400-e29b-41d4-a716-446655440000');
      mockRequest.resolvedTenantId = resolvedTenantId;

      const ctx = extractCtxFromRequest(mockRequest as FastifyRequest, SERVICE_NAME);

      expect(ctx.resolvedTenantId).toBe(resolvedTenantId);
      expect(ctx.resolvedTenantId?.attributes.value).toBe('770e8400-e29b-41d4-a716-446655440000');
    });

    it('should handle missing resolvedTenantId gracefully', () => {
      // Don't set resolvedTenantId on mockRequest
      const ctx = extractCtxFromRequest(mockRequest as FastifyRequest, SERVICE_NAME);

      expect(ctx.resolvedTenantId).toBeUndefined();
    });

    it('should include resolvedTenantId different from principal.tenantId', () => {
      const resolvedTenantId = new UUID('999e8400-e29b-41d4-a716-446655440000');
      mockRequest.resolvedTenantId = resolvedTenantId;

      const ctx = extractCtxFromRequest(mockRequest as FastifyRequest, SERVICE_NAME);

      // Principal's tenantId
      expect(ctx.principal.tenantId.attributes.value).toBe('660e8400-e29b-41d4-a716-446655440000');
      // Resolved tenantId (different from principal's)
      expect(ctx.resolvedTenantId?.attributes.value).toBe('999e8400-e29b-41d4-a716-446655440000');
    });

    it('should use provided serviceName in event context', () => {
      const resolvedTenantId = new UUID('888e8400-e29b-41d4-a716-446655440000');
      mockRequest = {
        ...mockRequest,
        resolvedTenantId,
        ip: '203.0.113.1',
        headers: {
          'x-correlation-id': 'corr-ctx-1',
          'user-agent': 'VitestAgent/1.0',
        },
      };

      const ctx = extractCtxFromRequest(mockRequest as FastifyRequest, 'incident-svc');

      // The event context should have the correct service name
      expect(ctx.events.ctx.service).toBe('incident-svc');
      expect(ctx.events.ctx.correlationId).toBe('corr-ctx-1');
      expect(ctx.events.ctx.userAgent).toBe('VitestAgent/1.0');
      expect(ctx.events.ctx.ipAddress).toBe('203.0.113.1');
      expect(ctx.events.ctx.tenantId).toBe(resolvedTenantId);
    });

    it('should include sessionId in event context if present', () => {
      const sessionRequest = {
        ...mockRequest,
        session: { id: 'sess-ctx-123' },
        ip: '203.0.113.3',
        headers: {},
      };

      const ctx = extractCtxFromRequest(
        sessionRequest as unknown as FastifyRequest & { session?: { id: string } },
        SERVICE_NAME,
      );

      expect(ctx.events.ctx.sessionId).toBe('sess-ctx-123');
      expect(ctx.events.ctx.service).toBe(SERVICE_NAME);
    });

    it('should not include optional event context fields if missing', () => {
      const localMockRequest = {
        ...mockRequest,
        ip: '203.0.113.4',
        headers: {},
      };

      const ctx = extractCtxFromRequest(localMockRequest as FastifyRequest, SERVICE_NAME);

      expect('correlationId' in ctx.events.ctx).toBe(false);
      expect('sessionId' in ctx.events.ctx).toBe(false);
      expect('userAgent' in ctx.events.ctx).toBe(false);
    });

    it('should handle missing principal and resolvedTenantId in event context', () => {
      const req = {
        log: mockRequest.log,
        headers: {},
        ip: '203.0.113.5',
      } as unknown as FastifyRequest;

      const ctx = extractCtxFromRequest(req, SERVICE_NAME);

      expect(ctx.events.ctx.userId).toEqual(new UUID(SYSTEM_UUID_VALUE));
      expect(ctx.events.ctx.tenantId).toEqual(new UUID(SYSTEM_UUID_VALUE));
      expect(ctx.events.ctx.service).toBe(SERVICE_NAME);
    });
  });
});
