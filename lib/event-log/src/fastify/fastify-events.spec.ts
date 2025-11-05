import { UUID } from '@intterra/shared-domain/value-objects';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Event, EventContext } from '../event';
import { buildEvent } from '../event';
import type { IEventLogPublisher } from '../publisher.interface';
import fastifyEventsPlugin from './fastify-events';
import type { FastifyEventsPluginOptions } from './fastify-events.types';

describe('fastifyEventsPlugin', () => {
  let fastify: FastifyInstance;
  let mockPublisher: IEventLogPublisher;
  let publishedEvents: Event<Record<string, unknown>>[];

  beforeEach(() => {
    // Reset state
    publishedEvents = [];

    // Create mock publisher
    mockPublisher = {
      publish: vi.fn(async (event: Event<Record<string, unknown>>) => {
        publishedEvents.push(event);
        return Promise.resolve({ success: true, event });
      }),
      publishBatch: vi.fn(),
      close: vi.fn(),
    };

    // Create fresh Fastify instance
    fastify = Fastify({ logger: false });
  });

  describe('plugin registration', () => {
    it('should register successfully with required options', async () => {
      await expect(
        fastify.register(fastifyEventsPlugin, {
          publisher: mockPublisher,
          serviceName: 'test-service',
        }),
      ).resolves.not.toThrow();
    });

    it('should throw error when publisher is missing', async () => {
      await expect(
        fastify.register(fastifyEventsPlugin, {
          serviceName: 'test-service',
        } as FastifyEventsPluginOptions),
      ).rejects.toThrow('FastifyEventsPlugin requires a publisher instance');
    });

    it('should throw error when serviceName is missing', async () => {
      await expect(
        fastify.register(fastifyEventsPlugin, {
          publisher: mockPublisher,
          serviceName: '',
        }),
      ).rejects.toThrow('FastifyEventsPlugin requires a serviceName');
    });
  });

  describe('static event configuration', () => {
    beforeEach(async () => {
      await fastify.register(fastifyEventsPlugin, {
        publisher: mockPublisher,
        serviceName: 'test-service',
      });
    });

    it('should publish attempt event with static config', async () => {
      fastify.get(
        '/test',
        {
          config: {
            events: {
              attempt: {
                eventType: 'test.attempt',
                eventData: { action: 'test' },
              },
            },
          },
        },
        () => ({ success: true }),
      );

      await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(publishedEvents).toHaveLength(1);
      expect(publishedEvents[0]).toMatchObject({
        eventType: 'test.attempt',
        eventData: { action: 'test' },
        service: 'test-service',
      });
    });

    it('should publish success event with static config', async () => {
      fastify.get(
        '/test',
        {
          config: {
            events: {
              success: {
                eventType: 'test.success',
                eventData: { result: 'ok' },
              },
            },
          },
        },
        () => ({ success: true }),
      );

      await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(publishedEvents).toHaveLength(1);
      expect(publishedEvents[0]).toMatchObject({
        eventType: 'test.success',
        eventData: { result: 'ok' },
        service: 'test-service',
      });
    });

    it('should publish failure event with static config', async () => {
      fastify.get(
        '/test',
        {
          config: {
            events: {
              failure: {
                eventType: 'test.failure',
                eventData: { reason: 'error' },
              },
            },
          },
        },
        () => {
          throw new Error('Test error');
        },
      );

      const response = await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(response.statusCode).toBe(500);
      expect(publishedEvents).toHaveLength(1);
      expect(publishedEvents[0]).toMatchObject({
        eventType: 'test.failure',
        eventData: { reason: 'error' },
        service: 'test-service',
      });
    });

    it('should publish static event without eventData', async () => {
      fastify.get(
        '/test',
        {
          config: {
            events: {
              attempt: {
                eventType: 'test.attempt',
              },
            },
          },
        },
        () => ({ success: true }),
      );

      await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(publishedEvents).toHaveLength(1);
      expect(publishedEvents[0]).toMatchObject({
        eventType: 'test.attempt',
        service: 'test-service',
      });
      expect(publishedEvents[0]?.eventData).toBeUndefined();
    });
  });

  describe('dynamic event configuration', () => {
    beforeEach(async () => {
      await fastify.register(fastifyEventsPlugin, {
        publisher: mockPublisher,
        serviceName: 'test-service',
      });
    });

    it('should publish attempt event with dynamic config', async () => {
      fastify.get(
        '/test',
        {
          config: {
            events: {
              attempt: {
                eventType: 'test.attempt',
                eventData: (request: FastifyRequest) => ({
                  url: request.url,
                  method: request.method,
                }),
              },
            },
          },
        },
        () => ({ success: true }),
      );

      await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(publishedEvents).toHaveLength(1);
      expect(publishedEvents[0]).toMatchObject({
        eventType: 'test.attempt',
        eventData: {
          url: '/test',
          method: 'GET',
        },
        service: 'test-service',
      });
    });

    it('should publish success event with dynamic config and reply access', async () => {
      fastify.get(
        '/test',
        {
          config: {
            events: {
              success: {
                eventType: 'test.success',
                eventData: async (_request: FastifyRequest, reply?: FastifyReply) => ({
                  statusCode: reply?.statusCode,
                }),
              },
            },
          },
        },
        () => ({ success: true }),
      );

      await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(publishedEvents).toHaveLength(1);
      expect(publishedEvents[0]).toMatchObject({
        eventType: 'test.success',
        eventData: {
          statusCode: 200,
        },
        service: 'test-service',
      });
    });

    it('should publish failure event with dynamic config and error access', async () => {
      fastify.get(
        '/test',
        {
          config: {
            events: {
              failure: {
                eventType: 'test.failure',
                eventData: async (
                  request: FastifyRequest,
                  _reply?: FastifyReply,
                  error?: Error,
                ) => ({
                  errorMessage: error?.message,
                  url: request.url,
                }),
              },
            },
          },
        },
        () => {
          throw new Error('Test error');
        },
      );

      const response = await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(response.statusCode).toBe(500);
      expect(publishedEvents).toHaveLength(1);
      expect(publishedEvents[0]).toMatchObject({
        eventType: 'test.failure',
        eventData: {
          errorMessage: 'Test error',
          url: '/test',
        },
        service: 'test-service',
      });
    });

    it('should publish dynamic event without eventData', async () => {
      fastify.get(
        '/test',
        {
          config: {
            events: {
              attempt: {
                eventType: 'test.attempt',
                eventData: () => undefined,
              },
            },
          },
        },
        () => ({ success: true }),
      );

      await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(publishedEvents).toHaveLength(1);
      expect(publishedEvents[0]).toMatchObject({
        eventType: 'test.attempt',
        service: 'test-service',
      });
      expect(publishedEvents[0]?.eventData).toBeUndefined();
    });
  });

  describe('multiple event stages', () => {
    beforeEach(async () => {
      await fastify.register(fastifyEventsPlugin, {
        publisher: mockPublisher,
        serviceName: 'test-service',
      });
    });

    it('should publish attempt and success events', async () => {
      fastify.get(
        '/test',
        {
          config: {
            events: {
              attempt: {
                eventType: 'test.attempt',
              },
              success: {
                eventType: 'test.success',
              },
            },
          },
        },
        () => ({ success: true }),
      );

      await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(publishedEvents).toHaveLength(2);
      expect(publishedEvents[0]?.eventType).toBe('test.attempt');
      expect(publishedEvents[1]?.eventType).toBe('test.success');
    });

    it('should publish attempt and failure events', async () => {
      fastify.get(
        '/test',
        {
          config: {
            events: {
              attempt: {
                eventType: 'test.attempt',
              },
              failure: {
                eventType: 'test.failure',
              },
            },
          },
        },
        () => {
          throw new Error('Test error');
        },
      );

      const response = await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(response.statusCode).toBe(500);
      expect(publishedEvents).toHaveLength(2);
      expect(publishedEvents[0]?.eventType).toBe('test.attempt');
      expect(publishedEvents[1]?.eventType).toBe('test.failure');
    });

    it('should publish all three event stages when configured', async () => {
      fastify.get(
        '/success',
        {
          config: {
            events: {
              attempt: {
                eventType: 'test.attempt',
              },
              success: {
                eventType: 'test.success',
              },
              failure: {
                eventType: 'test.failure',
              },
            },
          },
        },
        () => ({ success: true }),
      );

      // Test success path
      await fastify.inject({
        method: 'GET',
        url: '/success',
      });

      expect(publishedEvents).toHaveLength(2);
      expect(publishedEvents[0]?.eventType).toBe('test.attempt');
      expect(publishedEvents[1]?.eventType).toBe('test.success');
    });
  });

  describe('event publishing control', () => {
    beforeEach(async () => {
      await fastify.register(fastifyEventsPlugin, {
        publisher: mockPublisher,
        serviceName: 'test-service',
      });
    });

    it('should not publish events when disabled is true', async () => {
      fastify.get(
        '/test',
        {
          config: {
            events: {
              disabled: true,
              attempt: {
                eventType: 'test.attempt',
              },
              success: {
                eventType: 'test.success',
              },
            },
          },
        },
        () => ({ success: true }),
      );

      await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(publishedEvents).toHaveLength(0);
    });

    it('should not publish events when no config is present', async () => {
      fastify.get('/test', () => ({ success: true }));

      await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(publishedEvents).toHaveLength(0);
    });

    it('should not publish success event for non-2xx status codes', async () => {
      fastify.get(
        '/test',
        {
          config: {
            events: {
              success: {
                eventType: 'test.success',
              },
            },
          },
        },
        async (_request, reply) => {
          reply.code(404);
          return { error: 'Not found' };
        },
      );

      await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(publishedEvents).toHaveLength(0);
    });
  });

  describe('event context extraction', () => {
    let testFastify: FastifyInstance | undefined;

    beforeEach(async () => {
      await fastify.register(fastifyEventsPlugin, {
        publisher: mockPublisher,
        serviceName: 'test-service',
      });
      testFastify = undefined;
    });

    afterEach(async () => {
      if (testFastify) {
        await testFastify.close();
        testFastify = undefined;
      }
    });

    it('should include system UUID when principal is not available', async () => {
      fastify.get(
        '/test',
        {
          config: {
            events: {
              attempt: {
                eventType: 'test.attempt',
              },
            },
          },
        },
        () => ({ success: true }),
      );

      await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(publishedEvents).toHaveLength(1);
      expect(publishedEvents[0]?.userId.attributes.value).toBe(
        '00000000-0000-0000-0000-000000000000',
      );
      expect(publishedEvents[0]?.tenantId.attributes.value).toBe(
        '00000000-0000-0000-0000-000000000000',
      );
    });

    it('should use request principal when available', async () => {
      const userId = new UUID();
      const tenantId = new UUID();

      // Create a fresh Fastify instance for this test
      testFastify = Fastify({ logger: false });

      // Register a hook BEFORE the plugin that sets principal in onRequest
      // This ensures principal is available when context is extracted
      testFastify.addHook('onRequest', async (request, _reply) => {
        (request as { principal?: { userId: UUID } }).principal = { userId };
        (request as { resolvedTenantId?: UUID }).resolvedTenantId = tenantId;
      });

      // Now register the events plugin
      await testFastify.register(fastifyEventsPlugin, {
        publisher: mockPublisher,
        serviceName: 'test-service',
      });

      testFastify.get(
        '/test',
        {
          config: {
            events: {
              success: {
                eventType: 'test.success',
              },
            },
          },
        },
        () => ({ success: true }),
      );

      await testFastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(publishedEvents).toHaveLength(1);
      expect(publishedEvents[0]?.userId.attributes.value).toBe(userId.attributes.value);
      expect(publishedEvents[0]?.tenantId.attributes.value).toBe(tenantId.attributes.value);
    });

    it('should decorate request with eventPublishContext for manual publishing', async () => {
      await fastify.register(fastifyEventsPlugin, {
        publisher: mockPublisher,
        serviceName: 'test-service',
      });

      let capturedContext: EventContext | undefined;

      fastify.get(
        '/test',
        {
          config: {
            events: {
              // Configure only success event (no attempt)
              success: {
                eventType: 'test.success',
              },
            },
          },
        },
        async request => {
          // Access the decorated context (available after plugin extracts it)
          capturedContext = request.eventPublishContext;

          // Use it for additional manual publishing
          if (capturedContext !== undefined) {
            await mockPublisher.publish(
              buildEvent(capturedContext, {
                eventType: 'manual.event',
                eventData: { test: 'data' },
              }),
            );
          }

          return { success: true };
        },
      );

      await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      expect(capturedContext).toBeDefined();
      expect(capturedContext?.service).toBe('test-service');
      // Should have 2 events: manual event (from handler) + automatic success event
      expect(publishedEvents.length).toBeGreaterThanOrEqual(2);
      // Find the events we care about
      const manualEvent = publishedEvents.find(e => e.eventType === 'manual.event');
      const successEvent = publishedEvents.find(e => e.eventType === 'test.success');
      expect(manualEvent).toBeDefined();
      expect(successEvent).toBeDefined();
    });
  });

  describe('error handling', () => {
    it('should not break request when publishing fails by default', async () => {
      // Mock publisher that fails
      const failingPublisher: IEventLogPublisher = {
        publish: vi.fn(() => {
          throw new Error('Publishing failed');
        }),
        publishBatch: vi.fn(),
        close: vi.fn(),
      };

      await fastify.register(fastifyEventsPlugin, {
        publisher: failingPublisher,
        serviceName: 'test-service',
      });

      fastify.get(
        '/test',
        {
          config: {
            events: {
              attempt: {
                eventType: 'test.attempt',
              },
            },
          },
        },
        () => ({ success: true }),
      );

      const response = await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      // Request should still succeed even though publishing failed
      expect(response.statusCode).toBe(200);
      expect(failingPublisher.publish).toHaveBeenCalled();
    });

    it('should not break request when publishing fails and logPublishErrors is false', async () => {
      // Mock publisher that fails
      const failingPublisher: IEventLogPublisher = {
        publish: vi.fn(() => {
          throw new Error('Publishing failed');
        }),
        publishBatch: vi.fn(),
        close: vi.fn(),
      };

      await fastify.register(fastifyEventsPlugin, {
        publisher: failingPublisher,
        serviceName: 'test-service',
        logPublishErrors: false,
      });

      fastify.get(
        '/test',
        {
          config: {
            events: {
              attempt: {
                eventType: 'test.attempt',
              },
            },
          },
        },
        () => ({ success: true }),
      );

      const response = await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      // Request should still succeed
      expect(response.statusCode).toBe(200);
      expect(failingPublisher.publish).toHaveBeenCalled();
    });

    it('should throw error when throwOnPublishError is true', async () => {
      // Mock publisher that fails
      const failingPublisher: IEventLogPublisher = {
        publish: vi.fn(() => {
          throw new Error('Publishing failed');
        }),
        publishBatch: vi.fn(),
        close: vi.fn(),
      };

      await fastify.register(fastifyEventsPlugin, {
        publisher: failingPublisher,
        serviceName: 'test-service',
        throwOnPublishError: true,
      });

      fastify.get(
        '/test',
        {
          config: {
            events: {
              attempt: {
                eventType: 'test.attempt',
              },
            },
          },
        },
        () => ({ success: true }),
      );

      const response = await fastify.inject({
        method: 'GET',
        url: '/test',
      });

      // Request should fail
      expect(response.statusCode).toBe(500);
    });
  });
});
