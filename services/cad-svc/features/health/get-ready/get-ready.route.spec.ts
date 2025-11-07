import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fastify from 'fastify';
import { readyRoute } from './get-ready.route';

describe('GET /ready readiness route', () => {
  let app: ReturnType<typeof fastify>;

  beforeEach(() => {
    app = fastify({ logger: false });
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns 200 and ready payload when mediator reports ready', async () => {
    const mediator = {
      execute: (_action: string, _ctx: any) => ({
        ready: true,
        checks: { database: 'ok', storage: 'ok' },
      }),
    } as any;

    app.register(readyRoute as any, { mediator });
    await app.ready();

    const res = await app.inject({ method: 'GET', url: '/ready' });
    expect(res.statusCode).toBe(200);

    const body = JSON.parse(res.payload);
    expect(body).toHaveProperty('status', 'ready');
    expect(body).toHaveProperty('checks');
    expect(body.checks).toEqual({ database: 'ok', storage: 'ok' });
    expect(typeof body.timestamp).toBe('string');
    const ts = Date.parse(body.timestamp);
    expect(Number.isFinite(ts)).toBe(true);
    expect(Math.abs(Date.now() - ts)).toBeLessThan(5000);
  });

  it('returns 503 and not_ready payload when mediator reports not ready', async () => {
    const mediator = {
      execute: (_action: string, _ctx: any) => ({
        ready: false,
        checks: { database: 'down', storage: 'ok' },
      }),
    } as any;

    app.register(readyRoute as any, { mediator });
    await app.ready();

    const res = await app.inject({ method: 'GET', url: '/ready' });
    expect(res.statusCode).toBe(503);

    const body = JSON.parse(res.payload);
    expect(body).toHaveProperty('status', 'not_ready');
    expect(body).toHaveProperty('checks');
    expect(body.checks).toEqual({ database: 'down', storage: 'ok' });
    expect(typeof body.timestamp).toBe('string');
    const ts = Date.parse(body.timestamp);
    expect(Number.isFinite(ts)).toBe(true);
    expect(Math.abs(Date.now() - ts)).toBeLessThan(5000);
  });
});
