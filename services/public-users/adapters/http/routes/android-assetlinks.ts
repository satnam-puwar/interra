import { Type } from '@sinclair/typebox';
import type { AndroidAssetLinksConfig } from 'config';
import type { FastifyPluginCallback } from 'fastify';

// Define the Android Asset Links response schema
const androidAssetLinksSchema = Type.Array(
  Type.Object({
    relation: Type.Array(Type.String()),
    target: Type.Object({
      namespace: Type.String(),
      package_name: Type.String(),
      sha256_cert_fingerprints: Type.Array(Type.String()),
    }),
  }),
);

export interface AndroidAssetLinkOptions {
  config: AndroidAssetLinksConfig;
}

const androidAssetLinksRoutes: FastifyPluginCallback<AndroidAssetLinkOptions> = (fastify, opts, done) => {
  const { config } = opts;

  fastify.get(
    '/.well-known/assetlinks.json',
    {
      config: {
        auth: {
          allowAnonymous: true,
        },
      },
      schema: {
        summary: 'Android Asset Links',
        description: 'Returns Android Asset Links configuration for app links',
        tags: ['Well-Known'],
        security: [],
        response: {
          200: androidAssetLinksSchema,
        },
      },
    },
    async (_request, reply) => {
      return reply.type('application/json').send([
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: config.packageName,
            sha256_cert_fingerprints: config.sha256CertFingerprints,
          },
        },
      ]);
    },
  );

  done();
};

export default androidAssetLinksRoutes;
