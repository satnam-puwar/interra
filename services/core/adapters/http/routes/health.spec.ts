import { describe, it, beforeEach, expect } from 'vitest';
import healthRoutes from './health';
import { buildFastifyTestServer } from '../tests/server-factory';
import type { FastifyInstance } from 'fastify';

describe('health routes', () => {
  let fastify: FastifyInstance;

  beforeEach(async () => {
    fastify = buildFastifyTestServer();
    fastify.register(healthRoutes);
    await fastify.ready();
  });

  it('GET / returns health status', async () => {
    const res = await fastify.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.status).toBe('ok');
    expect(typeof body.uptime).toBe('number');
    expect(typeof body.timestamp).toBe('string');
    // Optionally, check timestamp is ISO string
    expect(() => new Date(body.timestamp)).not.toThrow();
  });
});
