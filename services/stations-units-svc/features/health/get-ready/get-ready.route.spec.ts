import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyWithAuth } from '../../../tests/server-factory';
import { readyRoute } from './get-ready.route';

describe('health routes', () => {
  let fastify: FastifyInstance;

  beforeEach(async () => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
    fastify = buildFastifyWithAuth();

    // Mock Kysely database
    const db = {
      selectFrom: vi.fn().mockReturnThis(),
      selectAll: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue([]),
    } as unknown as Kysely<any>;

    fastify.register(readyRoute, { db });

    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
  });

  describe('GET /ready', () => {
    it('returns readiness status when all checks pass', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/ready' });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('ready');
      expect(body.checks).toEqual({
        database: 'healthy',
      });
      expect(typeof body.timestamp).toBe('string');

      // Check timestamp is valid ISO string
      expect(() => new Date(body.timestamp)).not.toThrow();
      expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
    });

    it('returns unhealthy status when database is unhealthy (variant 1)', async () => {
      // Create a new fastify instance with unhealthy storage client
      vi.stubEnv('JWT_SECRET', 'test-secret-unhealthy');
      const unhealthyFastify = buildFastifyWithAuth();

      const healthyDb = {
        selectFrom: vi.fn().mockReturnThis(),
        selectAll: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        execute: vi.fn().mockRejectedValue(new Error('Database connection failed')),
      } as unknown as Kysely<any>;

      unhealthyFastify.register(readyRoute, { db: healthyDb });

      await unhealthyFastify.ready();

      const res = await unhealthyFastify.inject({ method: 'GET', url: '/ready' });

      expect(res.statusCode).toBe(503);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        database: 'unhealthy',
      });
      expect(typeof body.timestamp).toBe('string');

      await unhealthyFastify.close();
      vi.unstubAllEnvs();
    });

    it('returns unhealthy status when database is unhealthy (variant 2)', async () => {
      vi.stubEnv('JWT_SECRET', 'test-secret-error');
      const unhealthyFastify = buildFastifyWithAuth();

      const healthyDb = {
        selectFrom: vi.fn().mockReturnThis(),
        selectAll: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        execute: vi.fn().mockRejectedValue(new Error('Database connection failed')),
      } as unknown as Kysely<any>;

      unhealthyFastify.register(readyRoute, { db: healthyDb });
      await unhealthyFastify.ready();

      const res = await unhealthyFastify.inject({ method: 'GET', url: '/ready' });

      expect(res.statusCode).toBe(503);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        database: 'unhealthy',
      });
      expect(typeof body.timestamp).toBe('string');

      await unhealthyFastify.close();
      vi.unstubAllEnvs();
    });

    it('returns unhealthy status when database is unhealthy', async () => {
      vi.stubEnv('JWT_SECRET', 'test-secret-db-error');
      const unhealthyFastify = buildFastifyWithAuth();

      const unhealthyDb = {
        selectFrom: vi.fn().mockReturnThis(),
        selectAll: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        execute: vi.fn().mockRejectedValue(new Error('Database connection failed')),
      } as unknown as Kysely<any>;

      unhealthyFastify.register(readyRoute, { db: unhealthyDb });

      await unhealthyFastify.ready();

      const res = await unhealthyFastify.inject({ method: 'GET', url: '/ready' });

      expect(res.statusCode).toBe(503);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        database: 'unhealthy',
      });
      expect(typeof body.timestamp).toBe('string');

      await unhealthyFastify.close();
      vi.unstubAllEnvs();
    });

    it('returns unhealthy status when database is unhealthy (duplicate)', async () => {
      vi.stubEnv('JWT_SECRET', 'test-secret-both-error');
      const unhealthyFastify = buildFastifyWithAuth();

      const unhealthyDb = {
        selectFrom: vi.fn().mockReturnThis(),
        selectAll: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        execute: vi.fn().mockRejectedValue(new Error('Database connection failed')),
      } as unknown as Kysely<any>;

      unhealthyFastify.register(readyRoute, { db: unhealthyDb });
      await unhealthyFastify.ready();

      const res = await unhealthyFastify.inject({ method: 'GET', url: '/ready' });

      expect(res.statusCode).toBe(503);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        database: 'unhealthy',
      });
      expect(typeof body.timestamp).toBe('string');

      await unhealthyFastify.close();
      vi.unstubAllEnvs();
    });

    it('has correct response structure', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/ready' });

      const body = JSON.parse(res.body);
      expect(Object.keys(body).sort()).toEqual(['checks', 'status', 'timestamp']);
      expect(Object.keys(body.checks).sort()).toEqual(['database']);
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

  describe('content type and headers', () => {
    it('returns JSON content type for all endpoints', async () => {
      const endpoints = ['/ready'];

      for (const endpoint of endpoints) {
        const res = await fastify.inject({ method: 'GET', url: endpoint });
        expect(res.headers['content-type']).toContain('application/json');
      }
    });
  });

  describe('error handling', () => {
    it('only accepts GET method for all endpoints', async () => {
      const methods = ['POST', 'PUT', 'DELETE', 'PATCH'] as const;
      const endpoints = ['/ready'];

      for (const endpoint of endpoints) {
        for (const method of methods) {
          const res = await fastify.inject({ method, url: endpoint });
          expect(res.statusCode).toBe(404);
        }
      }
    });
  });

  describe('response schema validation', () => {
    it('ready endpoint response matches schema', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/ready' });
      const body = JSON.parse(res.body);

      expect(body).toMatchObject({
        status: expect.any(String),
        checks: expect.any(Object),
        timestamp: expect.any(String),
      });

      expect(body.status).toBe('ready');
      expect(body.checks).toMatchObject({
        database: expect.any(String),
      });
    });
  });
});
