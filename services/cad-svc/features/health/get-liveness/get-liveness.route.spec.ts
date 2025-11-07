import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fastify from 'fastify';
import { livenessRoute } from './get-liveness.route';
import { SERVICE_NAME } from '../../../service-name';

describe('GET /live liveness route', () => {
  let app: ReturnType<typeof fastify>;

  beforeEach(async () => {
    app = fastify({ logger: false });
    // register route
    livenessRoute(app as any);
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns alive status and expected fields', async () => {
    const res = await app.inject({ method: 'GET', url: '/live' });
    expect(res.statusCode).toBe(200);

    const body = JSON.parse(res.payload);
    expect(body).toHaveProperty('status', 'alive');
    expect(body).toHaveProperty('service', SERVICE_NAME);
    expect(typeof body.uptime_seconds).toBe('number');
    expect(body.uptime_seconds).toBeGreaterThanOrEqual(0);
    expect(body).toHaveProperty('version');

    // timestamp should be a valid ISO date-time and within a few seconds of now
    expect(typeof body.timestamp).toBe('string');
    const ts = Date.parse(body.timestamp);
    expect(Number.isFinite(ts)).toBe(true);
    const now = Date.now();
    expect(Math.abs(now - ts)).toBeLessThan(5000); // timestamp within 5s
  });
});
