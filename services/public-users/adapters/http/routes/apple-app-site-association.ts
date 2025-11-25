import { Type } from '@sinclair/typebox';
import type { AppleAppSiteAssociationConfig } from 'config';
import type { FastifyPluginCallback } from 'fastify';

// Define the Apple App Site Association response schema
const appleAppSiteAssociationSchema = Type.Object({
  applinks: Type.Object({
    apps: Type.Array(Type.String()),
    details: Type.Array(
      Type.Object({
        appIDs: Type.Array(Type.String()),
        components: Type.Array(
          Type.Object({
            '/': Type.String(),
          }),
        ),
      }),
    ),
  }),
});

export interface AppleAppSiteAssociationOptions {
  config: AppleAppSiteAssociationConfig;
}

const appleAppSiteAssociationRoutes: FastifyPluginCallback<AppleAppSiteAssociationOptions> = (fastify, opts, done) => {
  const { config } = opts;

  fastify.get(
    '/.well-known/apple-app-site-association',
    {
      config: {
        auth: {
          allowAnonymous: true,
        },
      },
      schema: {
        summary: 'Apple App Site Association',
        description: 'Returns Apple App Site Association configuration for universal links',
        tags: ['Well-Known'],
        security: [],
        response: {
          200: appleAppSiteAssociationSchema,
        },
      },
    },
    async (_request, reply) => {
      return reply.type('application/json').send({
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
    },
  );

  done();
};

export default appleAppSiteAssociationRoutes;
