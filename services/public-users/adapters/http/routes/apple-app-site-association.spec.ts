import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildFastifyWithMockDI } from '../tests/server-factory';
import appleAppSiteAssociationRoutes from './apple-app-site-association';
import { type AppleAppSiteAssociationConfig, getAppleAppSiteAssociationConfig } from 'config';

describe('Apple App Site Association Routes', () => {
  let fastify: FastifyInstance;
  let config: AppleAppSiteAssociationConfig;

  beforeAll(async () => {
    fastify = buildFastifyWithMockDI({});

    config = getAppleAppSiteAssociationConfig();

    fastify.register(appleAppSiteAssociationRoutes, {
      config,
    });

    await fastify.ready();
  });

  afterAll(async () => {
    await fastify.close();
  });

  describe('GET /.well-known/apple-app-site-association', () => {
    it('should return the Apple App Site Association configuration', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/.well-known/apple-app-site-association',
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('application/json');

      const body = JSON.parse(response.body);
      expect(body).toEqual({
        applinks: {
          apps: [],
          details: [
            {
              appIDs: config.appIDs,
              components: [
                {
                  '/': '/events*',
                },
              ],
            },
          ],
        },
      });
    });

    it('should be accessible without authentication', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/.well-known/apple-app-site-association',
        // No Authorization header
      });

      expect(response.statusCode).toBe(200);
    });

    it('should return valid JSON', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/.well-known/apple-app-site-association',
      });

      expect(() => JSON.parse(response.body)).not.toThrow();
    });
  });

  describe('Configuration-based responses', () => {
    it('should return appIDs from the provided config', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/.well-known/apple-app-site-association',
      });

      const body = JSON.parse(response.body);
      const config = getAppleAppSiteAssociationConfig();

      expect(body.applinks.details[0].appIDs).toEqual(config.appIDs);
    });

    it('should return different appIDs when config has multiple values', async () => {
      const customFastify = buildFastifyWithMockDI({});
      const customConfig = {
        appIDs: ['TEAM1.com.example.app', 'TEAM2.com.example.app.beta', 'TEAM3.com.example.app.staging'],
      };

      customFastify.register(appleAppSiteAssociationRoutes, {
        config: customConfig,
      });

      await customFastify.ready();

      const response = await customFastify.inject({
        method: 'GET',
        url: '/.well-known/apple-app-site-association',
      });

      const body = JSON.parse(response.body);
      expect(body.applinks.details[0].appIDs).toEqual(customConfig.appIDs);
      expect(body.applinks.details[0].appIDs).toHaveLength(3);

      await customFastify.close();
    });

    it('should return single appID when config has one value', async () => {
      const customFastify = buildFastifyWithMockDI({});
      const customConfig = {
        appIDs: ['CUSTOM123.com.custom.app'],
      };

      customFastify.register(appleAppSiteAssociationRoutes, {
        config: customConfig,
      });

      await customFastify.ready();

      const response = await customFastify.inject({
        method: 'GET',
        url: '/.well-known/apple-app-site-association',
      });

      const body = JSON.parse(response.body);
      expect(body.applinks.details[0].appIDs).toEqual(['CUSTOM123.com.custom.app']);
      expect(body.applinks.details[0].appIDs).toHaveLength(1);

      await customFastify.close();
    });
  });
});
