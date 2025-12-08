import type { FastifyInstance } from 'fastify';
import { beforeEach, describe, expect, it } from 'vitest';
import oauth2Routes from './oauth2';
import { buildFastifyTestServer } from '../tests/server-factory';
import { createMockDiContainer, createMockOauth2Service } from 'tests/fixtures';

describe('oauth2 routes', () => {
  let fastify: FastifyInstance;
  let diContainer: any;

  beforeEach(async () => {
    fastify = buildFastifyTestServer();
    const mockOauthService = createMockOauth2Service();
    diContainer = createMockDiContainer({ externalUserService: mockOauthService });

    fastify.decorate('diContainer', diContainer);
    fastify.decorateRequest('diContainer', { getter: () => diContainer });

    fastify.register(oauth2Routes, { prefix: '/oauth2' });
    await fastify.ready();
  });

  it('GET /login returns authUrl when state provided', async () => {
    const svc = diContainer.externalUserService;
    svc.externalAuthUrl.mockResolvedValueOnce({ authUrl: 'https://auth.test/redirect' });

    const res = await fastify.inject({ method: 'GET', url: '/oauth2/login?state=xyz' });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body).toEqual({ authUrl: 'https://auth.test/redirect' });
    expect(svc.externalAuthUrl).toHaveBeenCalledWith('xyz');
  });

  it('GET /login without state returns 400', async () => {
    const res = await fastify.inject({ method: 'GET', url: '/oauth2/login' });
    expect(res.statusCode).toBe(400);
  });

  it('GET /logout returns logoutUrl and sets expired cookie', async () => {
    const svc = diContainer.externalUserService;
    svc.getLogoutUrl.mockReturnValueOnce('https://auth.test/logout');

    const res = await fastify.inject({ method: 'GET', url: '/oauth2/logout' });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body).toEqual({ logoutUrl: 'https://auth.test/logout' });
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('GET /token redirects to callback with token', async () => {
    const svc = diContainer.externalUserService;
    svc.handleCallback.mockResolvedValueOnce({ appUrl: 'https://app.test/', accessToken: 'access-123' });

    const res = (await fastify.inject({
      method: 'GET',
      url: '/oauth2/token?code=abc&state=st',
    })) as any;
    // handler issues redirect
    expect([301, 302]).toContain(res.statusCode);
    const location = String(res.headers.location ?? res.headers.Location ?? res.headers.LOCATION ?? '');
    expect(location).toContain('callback');
    expect(location).toContain('token=access-123');
  });

  it('POST /forgot-password sends reset link and returns message', async () => {
    const svc = diContainer.externalUserService;
    svc.sendForgotPasswordLink.mockResolvedValueOnce(undefined);

    const res = await fastify.inject({
      method: 'POST',
      url: '/oauth2/forgot-password',
      payload: { email: 'u@example.com' },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body).toHaveProperty('message');
    expect(svc.sendForgotPasswordLink).toHaveBeenCalledWith({ email: 'u@example.com' });
  });

  it('POST /forgot-password with invalid email returns 400', async () => {
    const res = await fastify.inject({ method: 'POST', url: '/oauth2/forgot-password', payload: { email: 'bad' } });
    expect(res.statusCode).toBe(400);
  });
});
