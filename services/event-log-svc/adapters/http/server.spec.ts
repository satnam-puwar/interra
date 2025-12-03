import { type FastifyInstance } from 'fastify';
import { buildMockedRuntimeUseCases, buildMockMediator, createMockDIContainer } from 'tests/fixtures';
import { afterEach, beforeEach, describe, expect, it, type MockedObject, vi } from 'vitest';
import { buildServer } from './server';
import { getConfigFromEnvironment, resetEnvironment } from 'config/environment';
import type { AllUseCases, UseCaseKey } from '@features/use-cases';

describe('Event Log Server', () => {
  let server: FastifyInstance | undefined;
  let useCases: Record<UseCaseKey, MockedObject<AllUseCases>>;

  const setRequiredEnvVars = (): void => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret');
    vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://user:pass@localhost:5432/testdb');
    vi.stubEnv('SYSTEM_USER_ID', '550e8400-e29b-41d4-a716-446655440000');
    vi.stubEnv('SYSTEM_TENANT_ID', '550e8400-e29b-41d4-a716-446655440001');
  };

  beforeEach(async () => {
    // Set required environment variable for JWT
    setRequiredEnvVars();

    try {
      const config = getConfigFromEnvironment();
      useCases = buildMockedRuntimeUseCases();
      const mediator = buildMockMediator(useCases);
      const container = createMockDIContainer({ mediator });
      server = await buildServer({ config, container });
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
    resetEnvironment();
  });

  describe('Health endpoints', () => {
    it('GET /health/ready should return readiness status', async () => {
      expect(server).toBeDefined();
      if (!server) throw new Error('Server failed to initialize');

      useCases['health.getReady'].handle.mockResolvedValue({
        ready: true,
        checks: {
          database: 'healthy',
          serviceBus: 'healthy',
        },
      });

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

      // Wait 2 seconds to ensure uptime is measurable
      await new Promise(resolve => setTimeout(resolve, 2000));

      const response = await server.inject({
        method: 'GET',
        url: '/health/live',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.payload);
      expect(body.status).toBe('alive');
      expect(body.timestamp).toBeDefined();
    });
  });

  describe('Protected endpoints require authentication', () => {
    it('GET /events should return 401 without token', async () => {
      expect(server).toBeDefined();
      if (!server) throw new Error('Server failed to initialize');

      const response = await server.inject({
        method: 'GET',
        url: '/v1/events',
      });

      expect(response.statusCode).toBe(401);
    });

    it('GET /event-types should return 401 without token', async () => {
      expect(server).toBeDefined();
      if (!server) throw new Error('Server failed to initialize');

      const response = await server.inject({
        method: 'GET',
        url: '/v1/event-types',
      });

      expect(response.statusCode).toBe(401);
    });
  });
});
