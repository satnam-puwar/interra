import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyWithAuth } from '@tests/server-factory';
import { livenessRoute } from './get-liveness.route';
import { SERVICE_NAME } from '@src/service-name';

describe('health routes', () => {
  let fastify: FastifyInstance;

  beforeEach(async () => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
    fastify = buildFastifyWithAuth();

    fastify.register(livenessRoute);

    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
  });

  describe('GET /live', () => {
    it('returns alive status', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/live' });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('alive');
      expect(body.service).toBe(SERVICE_NAME);
      expect(body.version).toBe('1.0.0');
      expect(typeof body.uptime_seconds).toBe('number');
      expect(typeof body.timestamp).toBe('string');
      expect(body.uptime_seconds).toBeGreaterThanOrEqual(0);

      // Check timestamp is valid ISO string
      expect(() => new Date(body.timestamp)).not.toThrow();
      expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
    });

    it('has correct response structure', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/live' });

      const body = JSON.parse(res.body);
      // Ensure keys match the route's schema order: status, service, uptime_seconds, version, timestamp
      expect(Object.keys(body)).toEqual([
        'status',
        'service',
        'uptime_seconds',
        'version',
        'timestamp',
      ]);
    });

    it('uptime is a valid number', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/live' });

      const body = JSON.parse(res.body);
      expect(Number.isFinite(body.uptime_seconds)).toBe(true);
      expect(body.uptime_seconds).toBeGreaterThanOrEqual(0);
    });

    it('responds quickly', async () => {
      const start = Date.now();
      const res = await fastify.inject({ method: 'GET', url: '/live' });
      const duration = Date.now() - start;

      expect(res.statusCode).toBe(200);
      expect(duration).toBeLessThan(100); // Should respond in under 100ms
    });

    it('skips authentication', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: '/live',
        headers: {}, // No auth headers
      });

      expect(res.statusCode).toBe(200);
    });
  });

  describe('content type and headers', () => {
    it('returns JSON content type for all endpoints', async () => {
      const endpoints = ['/live'];

      for (const endpoint of endpoints) {
        const res = await fastify.inject({ method: 'GET', url: endpoint });
        expect(res.headers['content-type']).toContain('application/json');
      }
    });
  });

  describe('multiple requests', () => {
    it('uptime increases over time', async () => {
      const res1 = await fastify.inject({ method: 'GET', url: '/live' });

      // Wait a bit
      await new Promise(resolve => setTimeout(resolve, 10));

      const res2 = await fastify.inject({ method: 'GET', url: '/live' });

      const body1 = JSON.parse(res1.body);
      const body2 = JSON.parse(res2.body);

      expect(body2.uptime_seconds).toBeGreaterThanOrEqual(body1.uptime_seconds);
    });
  });

  describe('error handling', () => {
    it('only accepts GET method for all endpoints', async () => {
      const methods = ['POST', 'PUT', 'DELETE', 'PATCH'] as const;
      const endpoints = ['/live'];

      for (const endpoint of endpoints) {
        for (const method of methods) {
          const res = await fastify.inject({ method, url: endpoint });
          expect(res.statusCode).toBe(404);
        }
      }
    });
  });

  describe('response schema validation', () => {
    it('live endpoint response matches schema', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/live' });
      const body = JSON.parse(res.body);

      expect(body).toMatchObject({
        status: expect.any(String),
        service: expect.any(String),
        uptime_seconds: expect.any(Number),
        timestamp: expect.any(String),
        version: expect.any(String),
      });

      expect(body.status).toBe('alive');
      expect(body.service).toBe(SERVICE_NAME);
      expect(body.version).toBe('1.0.0');
    });
  });
});
