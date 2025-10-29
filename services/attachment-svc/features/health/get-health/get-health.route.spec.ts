import { buildFastifyWithAuth } from '@tests/server-factory';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildHealthRoute } from './get-health.route';

describe('health routes', () => {
  let fastify: FastifyInstance;

  beforeEach(async () => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
    fastify = buildFastifyWithAuth();

    buildHealthRoute(fastify);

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

  describe('content type and headers', () => {
    it('returns JSON content type for all endpoints', async () => {
      const endpoints = ['/health', '/health/ready', '/health/live'];

      for (const endpoint of endpoints) {
        const res = await fastify.inject({ method: 'GET', url: endpoint });
        expect(res.headers['content-type']).toContain('application/json');
      }
    });
  });

  describe('error handling', () => {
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
  });
});
