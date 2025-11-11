import { type FastifyInstance } from 'fastify';
import { createMockDIContainer } from 'tests/fixtures';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildServer } from './server';
import { getConfigFromEnvironment, resetEnvironment } from 'config/environment';

describe('Event Log Server', () => {
  let server: FastifyInstance | undefined;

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
      const container = createMockDIContainer();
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
      expect(body.uptimeSeconds).toBeGreaterThanOrEqual(0);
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
