import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import { createEntitySchema, errorResponseSchemas } from '@intterra/http';
import { transformModuleToDTO } from '@app/dtos';

const moduleAttributes = Type.Object({
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  isActive: Type.Boolean(),
});

const moduleSchema = createEntitySchema(moduleAttributes);

const moduleRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { moduleService } = fastify.diContainer;

  // GET /modules - list modules for tenant
  fastify.get(
    '/',
    {
      schema: {
        summary: 'List modules',
        description: 'List all available modules.',
        tags: ['Modules'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Array(moduleSchema),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (_request, reply) => {
      const modules = await moduleService.getAllModules();
      return reply.code(200).send(modules.map(transformModuleToDTO));
    },
  );
};

export default moduleRoutes;
