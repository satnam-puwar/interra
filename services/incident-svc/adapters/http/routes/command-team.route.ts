import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas } from '@intterra/http';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { commandTeamListResponseSchema } from '../schemas/command-team.schema';
import { serializeCommandTeamListResponseDTO } from '@app/dtos/command-team.dto';
import { tenantResolutionMiddleware, tenantHeaderSchema } from '@intterra/http';

const commandTeamRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { commandTeamService } = fastify.diContainer;

  // === Get All Command Teams (for dropdown) ===
  fastify.get(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Get all command teams',
        description: 'Retrieve a list of command teams for dropdown usage.',
        tags: ['Command Teams'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        response: {
          200: commandTeamListResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'command-team:read',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'command-team', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;

      const result = await commandTeamService.getCommandTeams(resolvedTenantId, principal);

      return reply.code(200).send(serializeCommandTeamListResponseDTO(result));
    },
  );
};

export default commandTeamRoutes;
