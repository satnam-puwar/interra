import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildFastifyWithMockDI } from '../tests/server-factory';
import androidAssetLinksRoutes from './android-assetlinks';
import { type AndroidAssetLinksConfig, getAndroidAssetLinksConfig } from 'config';

describe('Android Asset Links Routes', () => {
  let fastify: FastifyInstance;
  let config: AndroidAssetLinksConfig;

  beforeAll(async () => {
    fastify = buildFastifyWithMockDI({});

    config = getAndroidAssetLinksConfig();

    fastify.register(androidAssetLinksRoutes, {
      config,
    });

    await fastify.ready();
  });

  afterAll(async () => {
    await fastify.close();
  });

  describe('GET /.well-known/assetlinks.json', () => {
    it('should return the Android Asset Links configuration', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/.well-known/assetlinks.json',
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('application/json');

      const body = JSON.parse(response.body);
      expect(body).toEqual([
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: config.packageName,
            sha256_cert_fingerprints: config.sha256CertFingerprints,
          },
        },
      ]);
    });

    it('should be accessible without authentication', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/.well-known/assetlinks.json',
        // No Authorization header
      });

      expect(response.statusCode).toBe(200);
    });

    it('should return valid JSON array', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/.well-known/assetlinks.json',
      });

      const body = JSON.parse(response.body);
      expect(Array.isArray(body)).toBe(true);
      expect(body.length).toBe(1);
    });

    it('should have correct relation and target structure', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/.well-known/assetlinks.json',
      });

      const body = JSON.parse(response.body);
      expect(body[0]).toHaveProperty('relation');
      expect(body[0]).toHaveProperty('target');
      expect(body[0].target).toHaveProperty('namespace');
      expect(body[0].target).toHaveProperty('package_name');
      expect(body[0].target).toHaveProperty('sha256_cert_fingerprints');
    });
  });

  describe('Configuration-based responses', () => {
    it('should return package_name from the provided config', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/.well-known/assetlinks.json',
      });

      const body = JSON.parse(response.body);
      const config = getAndroidAssetLinksConfig();

      expect(body[0].target.package_name).toBe(config.packageName);
    });

    it('should return sha256_cert_fingerprints from the provided config', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/.well-known/assetlinks.json',
      });

      const body = JSON.parse(response.body);
      const config = getAndroidAssetLinksConfig();

      expect(body[0].target.sha256_cert_fingerprints).toEqual(config.sha256CertFingerprints);
    });

    it('should return custom package name when provided in config', async () => {
      const customFastify = buildFastifyWithMockDI({});
      const customConfig = {
        packageName: 'com.custom.app.production',
        sha256CertFingerprints: [
          'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99',
        ],
      };

      customFastify.register(androidAssetLinksRoutes, {
        config: customConfig,
      });

      await customFastify.ready();

      const response = await customFastify.inject({
        method: 'GET',
        url: '/.well-known/assetlinks.json',
      });

      const body = JSON.parse(response.body);
      expect(body[0].target.package_name).toBe(customConfig.packageName);

      await customFastify.close();
    });

    it('should return multiple fingerprints when config has multiple values', async () => {
      const customFastify = buildFastifyWithMockDI({});
      const customConfig = {
        packageName: 'com.example.app',
        sha256CertFingerprints: [
          '11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00',
          '22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11',
          'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99',
        ],
      };

      customFastify.register(androidAssetLinksRoutes, {
        config: customConfig,
      });

      await customFastify.ready();

      const response = await customFastify.inject({
        method: 'GET',
        url: '/.well-known/assetlinks.json',
      });

      const body = JSON.parse(response.body);
      expect(body[0].target.sha256_cert_fingerprints).toEqual(customConfig.sha256CertFingerprints);
      expect(body[0].target.sha256_cert_fingerprints).toHaveLength(3);

      await customFastify.close();
    });

    it('should use both custom package name and fingerprints together', async () => {
      const customFastify = buildFastifyWithMockDI({});
      const customConfig = {
        packageName: 'com.custom.myapp',
        sha256CertFingerprints: [
          'FF:EE:DD:CC:BB:AA:99:88:77:66:55:44:33:22:11:00:FF:EE:DD:CC:BB:AA:99:88:77:66:55:44:33:22:11:00',
        ],
      };

      customFastify.register(androidAssetLinksRoutes, {
        config: customConfig,
      });

      await customFastify.ready();

      const response = await customFastify.inject({
        method: 'GET',
        url: '/.well-known/assetlinks.json',
      });

      const body = JSON.parse(response.body);
      expect(body[0].target.package_name).toBe(customConfig.packageName);
      expect(body[0].target.sha256_cert_fingerprints).toEqual(customConfig.sha256CertFingerprints);

      await customFastify.close();
    });
  });
});
