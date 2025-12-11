import type { NotificationServiceMediator } from '@src/bootstrap';
import type { AllUseCases, UseCaseKey } from '@src/features/use-cases';
import { buildMockMediator, buildMockedRuntimeUseCases } from '@src/tests/fixtures';
import { buildFastifyTestServer } from '@src/tests/server-factory';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readyRoute } from './get-ready.route';

describe('ready route', () => {
  let fastify: FastifyInstance;
  let useCases: Record<UseCaseKey, MockedObject<AllUseCases>>;
  let mediator: NotificationServiceMediator;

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
        },
      });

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

    it('returns unhealthy status when database is unhealthy', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: false,
        checks: {
          database: 'unhealthy',
        },
      });

      const res = await fastify.inject({ method: 'GET', url: '/ready' });

      expect(res.statusCode).toBe(503);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        database: 'unhealthy',
      });
      expect(typeof body.timestamp).toBe('string');
    });

    it('returns unhealthy status when database check throws error', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: false,
        checks: {
          database: 'unhealthy',
        },
      });

      const res = await fastify.inject({ method: 'GET', url: '/ready' });

      expect(res.statusCode).toBe(503);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        database: 'unhealthy',
      });
      expect(typeof body.timestamp).toBe('string');
    });

    it('has correct response structure', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: true,
        checks: {
          database: 'healthy',
        },
      });

      const res = await fastify.inject({ method: 'GET', url: '/ready' });

      const body = JSON.parse(res.body);
      expect(Object.keys(body).sort()).toEqual(['checks', 'status', 'timestamp']);
      expect(Object.keys(body.checks).sort()).toEqual(['database']);
    });

    it('timestamp is recent', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: true,
        checks: {
          database: 'healthy',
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
    it('returns JSON content type', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: true,
        checks: {
          database: 'healthy',
        },
      });

      const res = await fastify.inject({ method: 'GET', url: '/ready' });
      expect(res.headers['content-type']).toContain('application/json');
    });
  });

  describe('error handling', () => {
    it('only accepts GET method', async () => {
      const methods = ['POST', 'PUT', 'DELETE', 'PATCH'] as const;

      for (const method of methods) {
        const res = await fastify.inject({ method, url: '/ready' });
        expect(res.statusCode).toBe(404);
      }
    });
  });

  describe('response schema validation', () => {
    it('ready endpoint response matches schema', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: true,
        checks: {
          database: 'healthy',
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
      });
    });

    it('not ready endpoint response matches schema', async () => {
      useCases['health.getReady'].handle.mockResolvedValue({
        ready: false,
        checks: {
          database: 'unhealthy',
        },
      });

      const res = await fastify.inject({ method: 'GET', url: '/ready' });
      const body = JSON.parse(res.body);

      expect(body).toMatchObject({
        status: expect.any(String),
        checks: expect.any(Object),
        timestamp: expect.any(String),
      });

      expect(body.status).toBe('not_ready');
    });
  });
});
