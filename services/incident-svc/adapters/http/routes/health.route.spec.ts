import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyWithAuth } from '../tests/server-factory';
import healthRoutes from './health.route';

describe('health routes', () => {
  let fastify: FastifyInstance;

  beforeEach(async () => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
    fastify = buildFastifyWithAuth();
    fastify.register(healthRoutes);
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
  });

  describe('GET /healthy', () => {
    it('returns health status', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/healthy' });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('ok');
      expect(typeof body.uptime).toBe('number');
      expect(typeof body.timestamp).toBe('string');
      expect(body.uptime).toBeGreaterThanOrEqual(0);

      // Check timestamp is valid ISO string
      expect(() => new Date(body.timestamp)).not.toThrow();
      expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
    });

    it('has correct response structure', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/healthy' });

      const body = JSON.parse(res.body);
      expect(Object.keys(body)).toEqual(['status', 'uptime', 'timestamp']);
    });

    it('returns consistent uptime type', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/healthy' });

      const body = JSON.parse(res.body);
      expect(Number.isFinite(body.uptime)).toBe(true);
    });

    it('skips authentication', async () => {
      // This test ensures the allowAnonymous config works
      const res = await fastify.inject({
        method: 'GET',
        url: '/healthy',
        headers: {}, // No auth headers
      });

      expect(res.statusCode).toBe(200);
    });
  });

  describe('GET /ready', () => {
    it('returns readiness status', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/ready' });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('ready');
      expect(typeof body.timestamp).toBe('string');

      // Check timestamp is valid ISO string
      expect(() => new Date(body.timestamp)).not.toThrow();
      expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
    });

    it('has correct response structure', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/ready' });

      const body = JSON.parse(res.body);
      expect(Object.keys(body)).toEqual(['status', 'timestamp']);
    });

    it('timestamp is recent', async () => {
      const beforeRequest = new Date();
      const res = await fastify.inject({ method: 'GET', url: '/ready' });
      const afterRequest = new Date();

      const body = JSON.parse(res.body);
      const responseTime = new Date(body.timestamp);

      expect(responseTime.getTime()).toBeGreaterThanOrEqual(beforeRequest.getTime());
      expect(responseTime.getTime()).toBeLessThanOrEqual(afterRequest.getTime());
    });

    it('skips authentication', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: '/ready',
        headers: {}, // No auth headers
      });

      expect(res.statusCode).toBe(200);
    });
  });

  describe('GET /ping', () => {
    it('returns alive status', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/ping' });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('alive');
      expect(typeof body.timestamp).toBe('string');

      // Check timestamp is valid ISO string
      expect(() => new Date(body.timestamp)).not.toThrow();
      expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
    });

    it('has correct response structure', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/ping' });

      const body = JSON.parse(res.body);
      expect(Object.keys(body)).toEqual(['status', 'timestamp']);
    });

    it('responds quickly', async () => {
      const start = Date.now();
      const res = await fastify.inject({ method: 'GET', url: '/ping' });
      const duration = Date.now() - start;

      expect(res.statusCode).toBe(200);
      expect(duration).toBeLessThan(100); // Should respond in under 100ms
    });

    it('skips authentication', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: '/ping',
        headers: {}, // No auth headers
      });

      expect(res.statusCode).toBe(200);
    });
  });

  describe('content type and headers', () => {
    it('returns JSON content type for all endpoints', async () => {
      const endpoints = ['/healthy', '/ready', '/ping'];

      for (const endpoint of endpoints) {
        const res = await fastify.inject({ method: 'GET', url: endpoint });
        expect(res.headers['content-type']).toContain('application/json');
      }
    });
  });

  describe('multiple requests', () => {
    it('health endpoint handles multiple concurrent requests', async () => {
      const requests = Array(5)
        .fill(null)
        .map(async () => fastify.inject({ method: 'GET', url: '/healthy' }));

      const responses = await Promise.all(requests);

      responses.forEach(res => {
        expect(res.statusCode).toBe(200);
        const body = JSON.parse(res.body);
        expect(body.status).toBe('ok');
      });
    });

    it('uptime increases over time', async () => {
      const res1 = await fastify.inject({ method: 'GET', url: '/healthy' });

      // Wait a bit
      await new Promise(resolve => setTimeout(resolve, 10));

      const res2 = await fastify.inject({ method: 'GET', url: '/healthy' });

      const body1 = JSON.parse(res1.body);
      const body2 = JSON.parse(res2.body);

      expect(body2.uptime).toBeGreaterThanOrEqual(body1.uptime);
    });

    it('all endpoints work concurrently', async () => {
      const requests = [
        fastify.inject({ method: 'GET', url: '/healthy' }),
        fastify.inject({ method: 'GET', url: '/ready' }),
        fastify.inject({ method: 'GET', url: '/ping' }),
      ];

      const [healthRes, readyRes, pingRes] = await Promise.all(requests);

      expect(healthRes.statusCode).toBe(200);
      expect(readyRes.statusCode).toBe(200);
      expect(pingRes.statusCode).toBe(200);

      const healthBody = JSON.parse(healthRes.body);
      const readyBody = JSON.parse(readyRes.body);
      const pingBody = JSON.parse(pingRes.body);

      expect(healthBody.status).toBe('ok');
      expect(readyBody.status).toBe('ready');
      expect(pingBody.status).toBe('alive');
    });
  });

  describe('error handling', () => {
    it('returns 404 for non-existent routes', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/non-existent' });
      expect(res.statusCode).toBe(404);
    });

    it('only accepts GET method for all endpoints', async () => {
      const methods = ['POST', 'PUT', 'DELETE', 'PATCH'] as const;
      const endpoints = ['/healthy', '/ready', '/ping'];

      for (const endpoint of endpoints) {
        for (const method of methods) {
          const res = await fastify.inject({ method, url: endpoint });
          expect(res.statusCode).toBe(404);
        }
      }
    });
  });

  describe('response schema validation', () => {
    it('healthy endpoint response matches schema', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/healthy' });
      const body = JSON.parse(res.body);

      // Validate against expected schema structure
      expect(body).toMatchObject({
        status: expect.any(String),
        uptime: expect.any(Number),
        timestamp: expect.any(String),
      });

      expect(body.status).toBe('ok');
    });

    it('ready endpoint response matches schema', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/ready' });
      const body = JSON.parse(res.body);

      expect(body).toMatchObject({
        status: expect.any(String),
        timestamp: expect.any(String),
      });

      expect(body.status).toBe('ready');
    });

    it('ping endpoint response matches schema', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/ping' });
      const body = JSON.parse(res.body);

      expect(body).toMatchObject({
        status: expect.any(String),
        timestamp: expect.any(String),
      });

      expect(body.status).toBe('alive');
    });
  });
});
