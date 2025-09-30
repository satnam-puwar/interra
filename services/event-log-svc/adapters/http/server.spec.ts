import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildServer } from './server';

describe('Event Log Server', () => {
  let server: FastifyInstance;

  beforeEach(async () => {
    // Set required environment variable for JWT
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-for-testing-only');
    server = await buildServer();
  });

  afterEach(async () => {
    await server.close();
    vi.unstubAllEnvs();
  });

  describe('Health endpoints', () => {
    it('GET /health should return service status', async () => {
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
      const response = await server.inject({
        method: 'GET',
        url: '/events',
      });

      expect(response.statusCode).toBe(401);
    });

    it('GET /event-types should return 401 without token', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/event-types',
      });

      expect(response.statusCode).toBe(401);
    });
  });
});
