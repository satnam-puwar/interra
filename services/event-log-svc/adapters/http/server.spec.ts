import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { type FastifyInstance } from 'fastify';
import { buildServer } from './server';
import type { EventLogServiceDIContainer } from 'di';

describe('Event Log Server', () => {
  let server: FastifyInstance | undefined;

  beforeEach(async () => {
    // Set required environment variable for JWT
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-for-testing-only');

    const container: EventLogServiceDIContainer = {
      database: {
        selectNoFrom: vi.fn().mockReturnValue({
          executeTakeFirst: vi.fn().mockResolvedValue({ test: 1 }),
        }),
      } as any,
      authorizationService: {} as any,
      authorizationClient: {} as any,
      eventLogRepository: {} as any,
      eventTypeRepository: {} as any,
      retentionPolicyRepository: {} as any,
      piiAccessLogRepository: {} as any,
      piiClassificationRuleRepository: {} as any,
      eventService: {} as any,
      eventTypeService: {} as any,
      retentionPolicyService: {} as any,
      piiAccessLogService: {} as any,
      piiClassificationService: {} as any,
      serviceBusConsumer: undefined,
    };

    try {
      server = await buildServer(container);
    } catch (error) {
      console.error('Failed to build server:', error);
      server = undefined;
    }
  });

  afterEach(async () => {
    if (server) {
      await server.close();
    }
    vi.unstubAllEnvs();
  });

  describe('Health endpoints', () => {
    it('GET /health should return service status', async () => {
      expect(server).toBeDefined();
      if (!server) throw new Error('Server failed to initialize');

      const response = await server.inject({
        method: 'GET',
        url: '/health',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.payload);
      expect(body.status).toBe('healthy');
      expect(body.service).toBe('event-log-svc');
      expect(body.version).toBe('1.0.0');
      expect(body.timestamp).toBeDefined();
    });

    it('GET /health/ready should return readiness status', async () => {
      expect(server).toBeDefined();
      if (!server) throw new Error('Server failed to initialize');

      const response = await server.inject({
        method: 'GET',
        url: '/health/ready',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.payload);
      expect(body.status).toBe('ready');
      expect(body.checks).toBeDefined();
      expect(body.timestamp).toBeDefined();
    });

    it('GET /health/live should return liveness status', async () => {
      expect(server).toBeDefined();
      if (!server) throw new Error('Server failed to initialize');

      const response = await server.inject({
        method: 'GET',
        url: '/health/live',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.payload);
      expect(body.status).toBe('alive');
      expect(body.uptime_seconds).toBeGreaterThanOrEqual(0);
      expect(body.timestamp).toBeDefined();
    });
  });

  describe('Protected endpoints require authentication', () => {
    it('GET /events should return 401 without token', async () => {
      expect(server).toBeDefined();
      if (!server) throw new Error('Server failed to initialize');

      const response = await server.inject({
        method: 'GET',
        url: '/api/v1/events',
      });

      expect(response.statusCode).toBe(401);
    });

    it('GET /event-types should return 401 without token', async () => {
      expect(server).toBeDefined();
      if (!server) throw new Error('Server failed to initialize');

      const response = await server.inject({
        method: 'GET',
        url: '/api/v1/event-types',
      });

      expect(response.statusCode).toBe(401);
    });
  });
});
