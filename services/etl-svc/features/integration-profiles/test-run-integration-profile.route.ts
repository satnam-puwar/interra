import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import { Type } from '@sinclair/typebox';

export interface TestRunIntegrationProfileRouteOptions {
  mediator: ETLServiceMediator;
}

export const testRunIntegrationProfileRoute: FastifyPluginCallback<TestRunIntegrationProfileRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  fastify.route({
    method: 'POST',
    url: '/:profileId/test-run',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Integration Profiles'],
      summary: 'Test run a Cloud Pull integration profile',
      description:
        'Executes a test fetch from the configured data source without storing data. Returns a preview of records for validation.',
      params: Type.Object({
        profileId: Type.String({ format: 'uuid' }),
      }),
      body: Type.Object({
        maxRecords: Type.Optional(
          Type.Number({
            minimum: 1,
            maximum: 100,
            default: 10,
            description: 'Maximum number of sample records to return',
          }),
        ),
      }),
      response: {
        200: Type.Object({
          success: Type.Boolean(),
          recordCount: Type.Number(),
          sampleData: Type.Array(Type.Record(Type.String(), Type.Unknown())),
          dataSourceType: Type.String(),
          error: Type.Optional(Type.String()),
        }),
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const { profileId } = req.params as { profileId: string };
      const { maxRecords } = req.body as { maxRecords?: number };

      const result = await opts.mediator.execute('integration-profile.test-run', ctx, {
        profileId,
        ...(maxRecords !== undefined && { maxRecords }),
      });

      return reply.code(200).send(result);
    },
  });

  done();
};
