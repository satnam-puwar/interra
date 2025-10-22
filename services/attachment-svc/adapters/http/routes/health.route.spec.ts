import type { IStorageClient } from '@src/domain/interfaces';
import type { AttachmentDatabase } from '@src/infrastructure/database/database';
import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyWithAuth } from '../tests/server-factory';
import { healthRoutes } from './health.route';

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
    } as unknown as Kysely<AttachmentDatabase>;

    // Mock IStorageClient
    const storageClient = {
      isHealthy: vi.fn().mockResolvedValue(true),
      calculateSHA256: vi.fn(),
      deleteFile: vi.fn(),
      uploadFile: vi.fn(),
      generateDownloadUrl: vi.fn(),
    } as IStorageClient;

    healthRoutes(fastify, db, storageClient);

    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
  });

  describe('GET /health', () => {
    it('returns health status', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/health' });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('healthy');
      expect(body.service).toBe('attachment-svc');
      expect(body.version).toBe('1.0.0');
      expect(typeof body.timestamp).toBe('string');

      // Check timestamp is valid ISO string
      expect(() => new Date(body.timestamp)).not.toThrow();
      expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
    });

    it('has correct response structure', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/health' });

      const body = JSON.parse(res.body);
      expect(Object.keys(body).sort()).toEqual(['service', 'status', 'timestamp', 'version']);
    });

    it('skips authentication', async () => {
      // This test ensures the allowAnonymous config works
      const res = await fastify.inject({
        method: 'GET',
        url: '/health',
        headers: {}, // No auth headers
      });

      expect(res.statusCode).toBe(200);
    });
  });

  describe('GET /health/ready', () => {
    it('returns readiness status when all checks pass', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/health/ready' });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('ready');
      expect(body.checks).toEqual({
        database: 'healthy',
        blob_storage: 'healthy',
      });
      expect(typeof body.timestamp).toBe('string');

      // Check timestamp is valid ISO string
      expect(() => new Date(body.timestamp)).not.toThrow();
      expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
    });

    it('returns unhealthy status when storage client is unhealthy', async () => {
      // Create a new fastify instance with unhealthy storage client
      vi.stubEnv('JWT_SECRET', 'test-secret-unhealthy');
      const unhealthyFastify = buildFastifyWithAuth();

      const healthyDb = {
        selectFrom: vi.fn().mockReturnThis(),
        selectAll: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([]),
      } as unknown as Kysely<AttachmentDatabase>;

      const unhealthyStorageClient = {
        isHealthy: vi.fn().mockResolvedValue(false),
        calculateSHA256: vi.fn(),
        deleteFile: vi.fn(),
        uploadFile: vi.fn(),
        generateDownloadUrl: vi.fn(),
      } as IStorageClient;

      healthRoutes(unhealthyFastify, healthyDb, unhealthyStorageClient);
      await unhealthyFastify.ready();

      const res = await unhealthyFastify.inject({ method: 'GET', url: '/health/ready' });

      expect(res.statusCode).toBe(503);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        database: 'healthy',
        blob_storage: 'unhealthy',
      });
      expect(typeof body.timestamp).toBe('string');

      await unhealthyFastify.close();
      vi.unstubAllEnvs();
    });

    it('returns unhealthy status when storage client throws error', async () => {
      vi.stubEnv('JWT_SECRET', 'test-secret-error');
      const unhealthyFastify = buildFastifyWithAuth();

      const healthyDb = {
        selectFrom: vi.fn().mockReturnThis(),
        selectAll: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue([]),
      } as unknown as Kysely<AttachmentDatabase>;

      const errorStorageClient = {
        isHealthy: vi.fn().mockRejectedValue(new Error('Storage connection failed')),
        calculateSHA256: vi.fn(),
        deleteFile: vi.fn(),
        uploadFile: vi.fn(),
        generateDownloadUrl: vi.fn(),
      } as IStorageClient;

      healthRoutes(unhealthyFastify, healthyDb, errorStorageClient);
      await unhealthyFastify.ready();

      const res = await unhealthyFastify.inject({ method: 'GET', url: '/health/ready' });

      expect(res.statusCode).toBe(503);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        database: 'healthy',
        blob_storage: 'unhealthy',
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
      } as unknown as Kysely<AttachmentDatabase>;

      const healthyStorageClient = {
        isHealthy: vi.fn().mockResolvedValue(true),
        calculateSHA256: vi.fn(),
        deleteFile: vi.fn(),
        uploadFile: vi.fn(),
        generateDownloadUrl: vi.fn(),
      } as IStorageClient;

      healthRoutes(unhealthyFastify, unhealthyDb, healthyStorageClient);
      await unhealthyFastify.ready();

      const res = await unhealthyFastify.inject({ method: 'GET', url: '/health/ready' });

      expect(res.statusCode).toBe(503);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        database: 'unhealthy',
        blob_storage: 'healthy',
      });
      expect(typeof body.timestamp).toBe('string');

      await unhealthyFastify.close();
      vi.unstubAllEnvs();
    });

    it('returns unhealthy status when both database and storage are unhealthy', async () => {
      vi.stubEnv('JWT_SECRET', 'test-secret-both-error');
      const unhealthyFastify = buildFastifyWithAuth();

      const unhealthyDb = {
        selectFrom: vi.fn().mockReturnThis(),
        selectAll: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        execute: vi.fn().mockRejectedValue(new Error('Database connection failed')),
      } as unknown as Kysely<AttachmentDatabase>;

      const unhealthyStorageClient = {
        isHealthy: vi.fn().mockResolvedValue(false),
        calculateSHA256: vi.fn(),
        deleteFile: vi.fn(),
        uploadFile: vi.fn(),
        generateDownloadUrl: vi.fn(),
      } as IStorageClient;

      healthRoutes(unhealthyFastify, unhealthyDb, unhealthyStorageClient);
      await unhealthyFastify.ready();

      const res = await unhealthyFastify.inject({ method: 'GET', url: '/health/ready' });

      expect(res.statusCode).toBe(503);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        database: 'unhealthy',
        blob_storage: 'unhealthy',
      });
      expect(typeof body.timestamp).toBe('string');

      await unhealthyFastify.close();
      vi.unstubAllEnvs();
    });

    it('has correct response structure', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/health/ready' });

      const body = JSON.parse(res.body);
      expect(Object.keys(body).sort()).toEqual(['checks', 'status', 'timestamp']);
      expect(Object.keys(body.checks).sort()).toEqual(['blob_storage', 'database']);
    });

    it('timestamp is recent', async () => {
      const beforeRequest = new Date();
      const res = await fastify.inject({ method: 'GET', url: '/health/ready' });
      const afterRequest = new Date();

      const body = JSON.parse(res.body);
      const responseTime = new Date(body.timestamp);

      expect(responseTime.getTime()).toBeGreaterThanOrEqual(beforeRequest.getTime());
      expect(responseTime.getTime()).toBeLessThanOrEqual(afterRequest.getTime());
    });

    it('skips authentication', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: '/health/ready',
        headers: {}, // No auth headers
      });

      expect(res.statusCode).toBe(200);
    });
  });

  describe('GET /health/live', () => {
    it('returns alive status', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/health/live' });

      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(body.status).toBe('alive');
      expect(typeof body.uptime_seconds).toBe('number');
      expect(typeof body.timestamp).toBe('string');
      expect(body.uptime_seconds).toBeGreaterThanOrEqual(0);

      // Check timestamp is valid ISO string
      expect(() => new Date(body.timestamp)).not.toThrow();
      expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
    });

    it('has correct response structure', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/health/live' });

      const body = JSON.parse(res.body);
      expect(Object.keys(body).sort()).toEqual(['status', 'timestamp', 'uptime_seconds']);
    });

    it('uptime is a valid number', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/health/live' });

      const body = JSON.parse(res.body);
      expect(Number.isFinite(body.uptime_seconds)).toBe(true);
      expect(body.uptime_seconds).toBeGreaterThanOrEqual(0);
    });

    it('responds quickly', async () => {
      const start = Date.now();
      const res = await fastify.inject({ method: 'GET', url: '/health/live' });
      const duration = Date.now() - start;

      expect(res.statusCode).toBe(200);
      expect(duration).toBeLessThan(100); // Should respond in under 100ms
    });

    it('skips authentication', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: '/health/live',
        headers: {}, // No auth headers
      });

      expect(res.statusCode).toBe(200);
    });
  });

  describe('content type and headers', () => {
    it('returns JSON content type for all endpoints', async () => {
      const endpoints = ['/health', '/health/ready', '/health/live'];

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
        .map(async () => fastify.inject({ method: 'GET', url: '/health' }));

      const responses = await Promise.all(requests);

      responses.forEach(res => {
        expect(res.statusCode).toBe(200);
        const body = JSON.parse(res.body);
        expect(body.status).toBe('healthy');
        expect(body.service).toBe('attachment-svc');
      });
    });

    it('uptime increases over time', async () => {
      const res1 = await fastify.inject({ method: 'GET', url: '/health/live' });

      // Wait a bit
      await new Promise(resolve => setTimeout(resolve, 10));

      const res2 = await fastify.inject({ method: 'GET', url: '/health/live' });

      const body1 = JSON.parse(res1.body);
      const body2 = JSON.parse(res2.body);

      expect(body2.uptime_seconds).toBeGreaterThanOrEqual(body1.uptime_seconds);
    });

    it('all endpoints work concurrently', async () => {
      const requests = [
        fastify.inject({ method: 'GET', url: '/health' }),
        fastify.inject({ method: 'GET', url: '/health/ready' }),
        fastify.inject({ method: 'GET', url: '/health/live' }),
      ];

      const [healthRes, readyRes, liveRes] = await Promise.all(requests);

      expect(healthRes.statusCode).toBe(200);
      expect(readyRes.statusCode).toBe(200);
      expect(liveRes.statusCode).toBe(200);

      const healthBody = JSON.parse(healthRes.body);
      const readyBody = JSON.parse(readyRes.body);
      const liveBody = JSON.parse(liveRes.body);

      expect(healthBody.status).toBe('healthy');
      expect(readyBody.status).toBe('ready');
      expect(liveBody.status).toBe('alive');
    });
  });

  describe('error handling', () => {
    it('returns 404 for non-existent routes', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/health/non-existent' });
      expect(res.statusCode).toBe(404);
    });

    it('only accepts GET method for all endpoints', async () => {
      const methods = ['POST', 'PUT', 'DELETE', 'PATCH'] as const;
      const endpoints = ['/health', '/health/ready', '/health/live'];

      for (const endpoint of endpoints) {
        for (const method of methods) {
          const res = await fastify.inject({ method, url: endpoint });
          expect(res.statusCode).toBe(404);
        }
      }
    });
  });

  describe('response schema validation', () => {
    it('health endpoint response matches schema', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/health' });
      const body = JSON.parse(res.body);

      // Validate against expected schema structure
      expect(body).toMatchObject({
        status: expect.any(String),
        service: expect.any(String),
        version: expect.any(String),
        timestamp: expect.any(String),
      });

      expect(body.status).toBe('healthy');
      expect(body.service).toBe('attachment-svc');
      expect(body.version).toBe('1.0.0');
    });

    it('ready endpoint response matches schema', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/health/ready' });
      const body = JSON.parse(res.body);

      expect(body).toMatchObject({
        status: expect.any(String),
        checks: expect.any(Object),
        timestamp: expect.any(String),
      });

      expect(body.status).toBe('ready');
      expect(body.checks).toMatchObject({
        database: expect.any(String),
        blob_storage: expect.any(String),
      });
    });

    it('live endpoint response matches schema', async () => {
      const res = await fastify.inject({ method: 'GET', url: '/health/live' });
      const body = JSON.parse(res.body);

      expect(body).toMatchObject({
        status: expect.any(String),
        uptime_seconds: expect.any(Number),
        timestamp: expect.any(String),
      });

      expect(body.status).toBe('alive');
    });
  });
});
