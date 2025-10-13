import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  tenantResolutionMiddleware,
  tenantHeaderSchema,
} from '@intterra/http';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { incidentSchema, createIncidentRequestSchema } from '../schemas/incident.schema';
import { transformIncidentToDTO, type CreateIncidentRequestDTO } from '@app/dtos';
import { UUID } from '@intterra/shared-domain/value-objects';

const incidentRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { incidentService } = fastify.diContainer;

  // === Create Incident ===
  fastify.post<{
    Body: CreateIncidentRequestDTO;
  }>(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Create a new incident',
        description: 'Creates a new incident with the provided details.',
        tags: ['Incident'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        body: createIncidentRequestSchema,
        response: {
          201: incidentSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'incident:create',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'incident', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;

      const result = await incidentService.createIncident(
        {
          tenantId: resolvedTenantId,
          name: request.body.name,
          description: request.body.description ?? null,
          incidentTypeId: new UUID(request.body.incidentTypeId),
          incidentSubTypeId:
            request.body.incidentSubTypeId != null
              ? new UUID(request.body.incidentSubTypeId)
              : null,
          incidentStatus: new UUID(request.body.incidentStatus),
          state: request.body.state,
          counties: request.body.counties ?? null,
          startedAt: new Date(request.body.startedAt),
          endedAt: request.body.endedAt != null ? new Date(request.body.endedAt) : null,
          workspaceId: request.body.workspaceId != null ? new UUID(request.body.workspaceId) : null,
          incidentCommandTeam:
            request.body.incidentCommandTeam != null
              ? new UUID(request.body.incidentCommandTeam)
              : null,
          adminUnits: request.body.adminUnits ?? null,
          locationDescription: request.body.locationDescription ?? null,
          geom: request.body.geom ?? null,
          isPublic: request.body.isPublic ?? false,
          hasAttachments: request.body.hasAttachments ?? false,
          parentIncidentId:
            request.body.parentIncidentId != null ? new UUID(request.body.parentIncidentId) : null,
          hyperlinks: request.body.hyperlinks ?? null,
        },
        principal,
      );

      return reply.code(201).send(transformIncidentToDTO(result));
    },
  );
};

export default incidentRoutes;
