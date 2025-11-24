import { describe, it, expect, beforeEach } from 'vitest';
import { createEvent, buildEvent } from './event';
import { MockEventLogPublisher } from './publisher.mock';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('Event Log Client', () => {
  describe('EventBuilder (fluent pattern)', () => {
    it('should build a valid event with all required fields', () => {
      interface TestEventData {
        [key: string]: unknown;
        message: string;
        count: number;
      }

      const userId = new UUID();
      const tenantId = new UUID();

      const event = createEvent<TestEventData>()
        .withUserId(userId)
        .withTenantId(tenantId)
        .withService('test-service')
        .withEventType('test.event')
        .withEventData({
          message: 'Hello',
          count: 42,
        })
        .build();

      expect(event.userId).toBe(userId.attributes.value);
      expect(event.tenantId).toBe(tenantId.attributes.value);
      expect(event.service).toBe('test-service');
      expect(event.eventType).toBe('test.event');
      expect(event.eventData).toBeDefined();
      expect(event.eventData?.message).toBe('Hello');
      expect(event.eventData?.count).toBe(42);
      expect(event.occurredAt).toBeDefined();
    });

    it('should build event with optional fields', () => {
      const userId = new UUID();
      const tenantId = new UUID();

      const event = createEvent<{ test: string }>()
        .withUserId(userId)
        .withTenantId(tenantId)
        .withService('test-service')
        .withEventType('test.event')
        .withEventData({ test: 'data' })
        .withCorrelationId('corr-123')
        .withSessionId('session-456')
        .withIpAddress('192.168.1.1')
        .withUserAgent('Test Agent')
        .withOccurredAt('2024-01-01T00:00:00.000Z')
        .build();

      expect(event.correlationId).toBe('corr-123');
      expect(event.sessionId).toBe('session-456');
      expect(event.ipAddress).toBe('192.168.1.1');
      expect(event.userAgent).toBe('Test Agent');
      expect(event.occurredAt).toBe('2024-01-01T00:00:00.000Z');
    });

    it('should throw error when required fields are missing', () => {
      expect(() => {
        createEvent<{ test: string }>().build();
      }).toThrow('userId is required');

      expect(() => {
        createEvent<{ test: string }>().withUserId(new UUID()).build();
      }).toThrow('tenantId is required');

      expect(() => {
        createEvent<{ test: string }>().withUserId(new UUID()).withTenantId(new UUID()).build();
      }).toThrow('service is required');
    });
  });

  describe('MockEventLogPublisher', () => {
    let publisher: MockEventLogPublisher;

    beforeEach(() => {
      publisher = new MockEventLogPublisher();
    });

    it('should publish a single event successfully', async () => {
      const event = createEvent<{ test: string }>()
        .withUserId(new UUID())
        .withTenantId(new UUID())
        .withService('test-svc')
        .withEventType('test.event')
        .withEventData({ test: 'data' })
        .build();

      const result = await publisher.publish(event);

      expect(result.success).toBe(true);
      expect(result.error).toBeUndefined();
      expect(publisher.getEventCount()).toBe(1);
    });

    it('should publish event without eventData', async () => {
      const event = createEvent()
        .withUserId(new UUID())
        .withTenantId(new UUID())
        .withService('test-svc')
        .withEventType('user.logout')
        .build();

      const result = await publisher.publish(event);

      expect(result.success).toBe(true);
      expect(result.error).toBeUndefined();
      expect(publisher.getEventCount()).toBe(1);

      const events = publisher.getPublishedEvents();
      expect(events[0].eventData).toBeUndefined();
    });

    it('should publish multiple events in batch', async () => {
      const events = [
        createEvent<{ id: number }>()
          .withUserId(new UUID())
          .withTenantId(new UUID())
          .withService('test-svc')
          .withEventType('test.event')
          .withEventData({ id: 1 })
          .build(),
        createEvent<{ id: number }>()
          .withUserId(new UUID())
          .withTenantId(new UUID())
          .withService('test-svc')
          .withEventType('test.event')
          .withEventData({ id: 2 })
          .build(),
      ];

      const results = await publisher.publishBatch(events);

      expect(results).toHaveLength(2);
      expect(results.every(r => r.success)).toBe(true);
      expect(publisher.getEventCount()).toBe(2);
    });

    it('should retrieve events by type', async () => {
      await publisher.publish(
        createEvent<{ test: string }>()
          .withUserId(new UUID())
          .withTenantId(new UUID())
          .withService('test-svc')
          .withEventType('user.login')
          .withEventData({ test: 'data' })
          .build(),
      );

      await publisher.publish(
        createEvent<{ test: string }>()
          .withUserId(new UUID())
          .withTenantId(new UUID())
          .withService('test-svc')
          .withEventType('user.logout')
          .withEventData({ test: 'data' })
          .build(),
      );

      const loginEvents = publisher.getEventsByType('user.login');
      expect(loginEvents).toHaveLength(1);
      expect(loginEvents[0].eventType).toBe('user.login');
    });

    it('should simulate publish failures', async () => {
      publisher.setFailure(true, 'Test error');

      const event = createEvent<{ test: string }>()
        .withUserId(new UUID())
        .withTenantId(new UUID())
        .withService('test-svc')
        .withEventType('test.event')
        .withEventData({ test: 'data' })
        .build();

      const result = await publisher.publish(event);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Test error');
      expect(publisher.getEventCount()).toBe(0);
    });

    it('should clear all events', async () => {
      await publisher.publish(
        createEvent<{ test: string }>()
          .withUserId(new UUID())
          .withTenantId(new UUID())
          .withService('test-svc')
          .withEventType('test.event')
          .withEventData({ test: 'data' })
          .build(),
      );

      expect(publisher.getEventCount()).toBe(1);

      publisher.clearEvents();
      expect(publisher.getEventCount()).toBe(0);
    });

    it('should close without error', async () => {
      await expect(publisher.close()).resolves.not.toThrow();
    });
  });

  describe('buildEvent (context + details pattern)', () => {
    it('should create a valid event with all required fields', () => {
      interface TestEventData {
        [key: string]: unknown;
        message: string;
        count: number;
      }

      const context = {
        userId: new UUID(),
        tenantId: new UUID(),
        service: 'test-service',
      };

      const event = buildEvent<TestEventData>(context, {
        eventType: 'test.event',
        eventData: {
          message: 'Hello',
          count: 42,
        },
      });

      expect(event.userId).toBe(context.userId.attributes.value);
      expect(event.tenantId).toBe(context.tenantId.attributes.value);
      expect(event.service).toBe('test-service');
      expect(event.eventType).toBe('test.event');
      expect(event.eventData?.message).toBe('Hello');
      expect(event.eventData?.count).toBe(42);
      expect(event.occurredAt).toBeDefined();
    });

    it('should create event without eventData', () => {
      const context = {
        userId: new UUID(),
        tenantId: new UUID(),
        service: 'test-service',
      };

      const event = buildEvent(context, {
        eventType: 'user.logout',
      });

      expect(event.userId).toBe(context.userId.attributes.value);
      expect(event.eventType).toBe('user.logout');
      expect(event.eventData).toBeUndefined();
    });

    it('should create event with all optional fields', () => {
      const context = {
        userId: new UUID(),
        tenantId: new UUID(),
        service: 'test-service',
        correlationId: 'corr-123',
        sessionId: 'session-456',
        ipAddress: '192.168.1.1',
        userAgent: 'Test Agent',
        occurredAt: '2024-01-01T00:00:00.000Z',
      };

      const event = buildEvent<{ test: string }>(context, {
        eventType: 'test.event',
        eventData: { test: 'data' },
      });

      expect(event.correlationId).toBe('corr-123');
      expect(event.sessionId).toBe('session-456');
      expect(event.ipAddress).toBe('192.168.1.1');
      expect(event.userAgent).toBe('Test Agent');
      expect(event.occurredAt).toBe('2024-01-01T00:00:00.000Z');
    });

    it('should auto-generate occurredAt when not provided', () => {
      const before = new Date().toISOString();

      const context = {
        userId: new UUID(),
        tenantId: new UUID(),
        service: 'test-service',
      };

      const event = buildEvent<{ test: string }>(context, {
        eventType: 'test.event',
        eventData: { test: 'data' },
      });

      const after = new Date().toISOString();

      expect(event.occurredAt).toBeDefined();
      expect(event.occurredAt >= before).toBe(true);
      expect(event.occurredAt <= after).toBe(true);
    });

    it('should work with publisher', async () => {
      const publisher = new MockEventLogPublisher();

      const context = {
        userId: new UUID(),
        tenantId: new UUID(),
        service: 'test-svc',
      };

      const event = buildEvent<{ action: string }>(context, {
        eventType: 'user.action',
        eventData: { action: 'clicked' },
      });

      const result = await publisher.publish(event);

      expect(result.success).toBe(true);
      expect(publisher.getEventCount()).toBe(1);
    });

    it('should only include defined optional fields', () => {
      const context = {
        userId: new UUID(),
        tenantId: new UUID(),
        service: 'test-service',
        correlationId: 'corr-123',
        // sessionId, ipAddress, userAgent not provided
      };

      const event = buildEvent<{ test: string }>(context, {
        eventType: 'test.event',
        eventData: { test: 'data' },
      });

      expect(event.correlationId).toBe('corr-123');
      expect(event.sessionId).toBeUndefined();
      expect(event.ipAddress).toBeUndefined();
      expect(event.userAgent).toBeUndefined();
    });

    it('should create event with separate context and details', () => {
      const context = {
        userId: new UUID(),
        tenantId: new UUID(),
        service: 'test-service',
        ipAddress: '192.168.1.1',
        userAgent: 'Test Agent',
      };

      const event = buildEvent(context, {
        eventType: 'user.login',
        eventData: { method: 'password' },
      });

      expect(event.userId).toBe(context.userId.attributes.value);
      expect(event.tenantId).toBe(context.tenantId.attributes.value);
      expect(event.service).toBe('test-service');
      expect(event.eventType).toBe('user.login');
      expect(event.eventData?.method).toBe('password');
      expect(event.ipAddress).toBe('192.168.1.1');
      expect(event.userAgent).toBe('Test Agent');
    });

    it('should create event without eventData using context + details', () => {
      const context = {
        userId: new UUID(),
        tenantId: new UUID(),
        service: 'identity-svc',
      };

      const event = buildEvent(context, {
        eventType: 'user.logout',
      });

      expect(event.userId).toBe(context.userId.attributes.value);
      expect(event.eventType).toBe('user.logout');
      expect(event.eventData).toBeUndefined();
    });

    it('should handle all context fields in two-argument form', () => {
      const context = {
        userId: new UUID(),
        tenantId: new UUID(),
        service: 'test-service',
        correlationId: 'corr-123',
        sessionId: 'session-456',
        ipAddress: '192.168.1.1',
        userAgent: 'Test Agent',
        occurredAt: '2024-01-01T00:00:00.000Z',
      };

      const event = buildEvent(context, {
        eventType: 'test.event',
        eventData: { test: 'value' },
      });

      expect(event.correlationId).toBe('corr-123');
      expect(event.sessionId).toBe('session-456');
      expect(event.ipAddress).toBe('192.168.1.1');
      expect(event.userAgent).toBe('Test Agent');
      expect(event.occurredAt).toBe('2024-01-01T00:00:00.000Z');
    });

    it('should work with publisher', async () => {
      const publisher = new MockEventLogPublisher();

      const context = {
        userId: new UUID(),
        tenantId: new UUID(),
        service: 'test-svc',
      };

      const event = buildEvent(context, {
        eventType: 'user.action',
        eventData: { action: 'clicked' },
      });

      const result = await publisher.publish(event);

      expect(result.success).toBe(true);
      expect(publisher.getEventCount()).toBe(1);
    });
  });
});
