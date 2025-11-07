import { describe, it, expect, beforeEach } from 'vitest';
import type { FastifyRequest } from 'fastify';
import { UUID } from '@intterra/shared-domain/value-objects';
import { extractEventContext } from './fastify-helpers';
import type { EventContext } from '@intterra/event-log';

// System UUID value - should match the one in fastify-helpers.ts
const SYSTEM_UUID_VALUE = '00000000-0000-0000-0000-000000000000';
const SYSTEM_UUID = new UUID(SYSTEM_UUID_VALUE);

describe('Fastify Helpers', () => {
  let userId: UUID;
  let tenantId: UUID;

  beforeEach(() => {
    userId = new UUID();
    tenantId = new UUID();
  });

  describe('extractEventContext', () => {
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

      const context = extractEventContext(mockRequest, 'identity-svc');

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

      const context = extractEventContext(mockRequest, 'incident-svc');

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

      const context = extractEventContext(mockRequest, 'test-svc');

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

      const context = extractEventContext(mockRequest, 'test-svc');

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

      const context = extractEventContext(mockRequest, 'test-svc');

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

      const context = extractEventContext(mockRequest, 'test-svc');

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

      const context = extractEventContext(mockRequest, 'test-svc');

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

      const context1 = extractEventContext(mockRequest, 'identity-svc');
      expect(context1.service).toBe('identity-svc');

      const context2 = extractEventContext(mockRequest, 'incident-svc');
      expect(context2.service).toBe('incident-svc');

      const context3 = extractEventContext(mockRequest, 'attachment-svc');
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

      const context: EventContext = extractEventContext(mockRequest, 'test-svc');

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

      const context = extractEventContext(mockRequest, 'test-svc');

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

      const context = extractEventContext(mockRequest, 'test-svc');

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

      const context = extractEventContext(mockRequest, 'test-svc');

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

      const context = extractEventContext(mockRequest, 'test-svc');

      // Empty strings should still be set (not undefined)
      expect(context.correlationId).toBe('');
      expect(context.userAgent).toBe('');
    });
  });
});
