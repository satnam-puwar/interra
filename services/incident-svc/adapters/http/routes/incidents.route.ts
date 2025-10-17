import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  tenantResolutionMiddleware,
  tenantHeaderSchema,
} from '@intterra/http';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { incidentSchema, createIncidentRequestSchema } from '../schemas/incidents.schema';
import { transformIncidentToDTO } from '@app/dtos';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Point } from 'geojson';

// HTTP Request DTO - lives in the route layer
interface CreateIncidentRequestDTO {
  name: string;
  description?: string;
  incidentTypeId: string;
  incidentSubTypeId?: string;
  incidentStatus: string;
  state: string;
  counties?: string[];
  startedAt: string;
  endedAt?: string;
  workspaceId?: string;
  incidentCommandTeam?: string;
  adminUnits?: string[];
  locationDescription?: string;
  geom?: Point;
  isPublic?: boolean;
  hasAttachments?: boolean;
  parentIncidentId?: string;
  hyperlinks?: unknown[];
}

// Service layer payload - lives in the route layer
interface CreateIncidentServicePayload {
  tenantId: UUID;
  name: string;
  description?: string;
  incidentTypeId: UUID;
  incidentSubTypeId?: UUID;
  incidentStatus: UUID;
  state: string;
  counties?: string[];
  startedAt: Date;
  endedAt?: Date;
  workspaceId?: UUID;
  incidentCommandTeam?: UUID;
  adminUnits?: string[];
  locationDescription?: string;
  geom?: Point;
  isPublic?: boolean;
  hasAttachments?: boolean;
  parentIncidentId?: UUID;
  hyperlinks?: unknown[];
}

// Transform HTTP DTO to service payload - lives in the route layer
function transformCreateIncidentDTOToPayload(
  dto: CreateIncidentRequestDTO,
  tenantId: UUID,
): CreateIncidentServicePayload {
  return {
    tenantId,
    name: dto.name,
    incidentTypeId: new UUID(dto.incidentTypeId),
    incidentStatus: new UUID(dto.incidentStatus),
    state: dto.state,
    startedAt: new Date(dto.startedAt),
    isPublic: dto.isPublic ?? false,
    hasAttachments: dto.hasAttachments ?? false,
    ...(dto.description !== undefined && { description: dto.description }),
    ...(dto.incidentSubTypeId !== undefined && {
      incidentSubTypeId: new UUID(dto.incidentSubTypeId),
    }),
    ...(dto.counties !== undefined && { counties: dto.counties }),
    ...(dto.endedAt !== undefined && { endedAt: new Date(dto.endedAt) }),
    ...(dto.workspaceId !== undefined && { workspaceId: new UUID(dto.workspaceId) }),
    ...(dto.incidentCommandTeam !== undefined && {
      incidentCommandTeam: new UUID(dto.incidentCommandTeam),
    }),
    ...(dto.adminUnits !== undefined && { adminUnits: dto.adminUnits }),
    ...(dto.locationDescription !== undefined && { locationDescription: dto.locationDescription }),
    ...(dto.geom !== undefined && { geom: dto.geom }),
    ...(dto.parentIncidentId !== undefined && { parentIncidentId: new UUID(dto.parentIncidentId) }),
    ...(dto.hyperlinks !== undefined && { hyperlinks: dto.hyperlinks }),
  };
}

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

      const payload = transformCreateIncidentDTOToPayload(request.body, resolvedTenantId);
      const result = await incidentService.createIncident(payload, resolvedTenantId, principal);

      return reply.code(201).send(transformIncidentToDTO(result));
    },
  );
};

export default incidentRoutes;
