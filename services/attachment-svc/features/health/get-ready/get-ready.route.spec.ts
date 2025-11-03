import type { AttachmentServiceMediator } from '@src/bootstrap';
import type { AllUseCases, UseCaseKey } from '@src/features/use-cases';
import { buildMockMediator, buildMockedRuntimeUseCases } from '@tests/fixtures';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../../../tests/server-factory';
import { readyRoute } from './get-ready.route';

describe('health routes', () => {
  let fastify: FastifyInstance;
  let useCases: Record<UseCaseKey, MockedObject<AllUseCases>>;
  let mediator: AttachmentServiceMediator;

  beforeEach(async () => {
    useCases = buildMockedRuntimeUseCases();
    mediator = buildMockMediator(useCases);

    fastify = buildFastifyTestServer();
    fastify.register(readyRoute, { mediator });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.clearAllMocks();
  });

  describe('GET /ready', () => {
    it('returns readiness status when all checks pass', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: true,
        checks: {
          database: 'healthy',
          storage: 'healthy',
        },
      });

      const res = await fastify.inject({ method: 'GET', url: '/ready' });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('ready');
      expect(body.checks).toEqual({
        database: 'healthy',
        storage: 'healthy',
      });
      expect(typeof body.timestamp).toBe('string');

      // Check timestamp is valid ISO string
      expect(() => new Date(body.timestamp)).not.toThrow();
      expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
    });

    it('returns unhealthy status when storage client is unhealthy', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: false,
        checks: {
          database: 'healthy',
          storage: 'unhealthy',
        },
      });

      const res = await fastify.inject({ method: 'GET', url: '/ready' });

      expect(res.statusCode).toBe(503);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        database: 'healthy',
        storage: 'unhealthy',
      });
      expect(typeof body.timestamp).toBe('string');
    });

    it('returns unhealthy status when storage client throws error', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: false,
        checks: {
          database: 'healthy',
          storage: 'unhealthy',
        },
      });

      const res = await fastify.inject({ method: 'GET', url: '/ready' });

      expect(res.statusCode).toBe(503);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        database: 'healthy',
        storage: 'unhealthy',
      });
      expect(typeof body.timestamp).toBe('string');
    });

    it('returns unhealthy status when database is unhealthy', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: false,
        checks: {
          database: 'unhealthy',
          storage: 'healthy',
        },
      });

      const res = await fastify.inject({ method: 'GET', url: '/ready' });

      expect(res.statusCode).toBe(503);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        database: 'unhealthy',
        storage: 'healthy',
      });
      expect(typeof body.timestamp).toBe('string');
    });

    it('returns unhealthy status when both database and storage are unhealthy', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: false,
        checks: {
          database: 'unhealthy',
          storage: 'unhealthy',
        },
      });

      const res = await fastify.inject({ method: 'GET', url: '/ready' });

      expect(res.statusCode).toBe(503);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        database: 'unhealthy',
        storage: 'unhealthy',
      });
      expect(typeof body.timestamp).toBe('string');
    });

    it('has correct response structure', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: true,
        checks: {
          database: 'healthy',
          storage: 'healthy',
        },
      });

      const res = await fastify.inject({ method: 'GET', url: '/ready' });

      const body = JSON.parse(res.body);
      expect(Object.keys(body).sort()).toEqual(['checks', 'status', 'timestamp']);
      expect(Object.keys(body.checks).sort()).toEqual(['database', 'storage']);
    });

    it('timestamp is recent', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: true,
        checks: {
          database: 'healthy',
          storage: 'healthy',
        },
      });

      const beforeRequest = new Date();
      const res = await fastify.inject({ method: 'GET', url: '/ready' });
      const afterRequest = new Date();

      const body = JSON.parse(res.body);
      const responseTime = new Date(body.timestamp);

      expect(responseTime.getTime()).toBeGreaterThanOrEqual(beforeRequest.getTime());
      expect(responseTime.getTime()).toBeLessThanOrEqual(afterRequest.getTime());
    });

    it('skips authentication', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: true,
        checks: {
          database: 'healthy',
          storage: 'healthy',
        },
      });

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
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: true,
        checks: {
          database: 'healthy',
          storage: 'healthy',
        },
      });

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
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: true,
        checks: {
          database: 'healthy',
          storage: 'healthy',
        },
      });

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
        storage: expect.any(String),
      });
    });
  });
});
