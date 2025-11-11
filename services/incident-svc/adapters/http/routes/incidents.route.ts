import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas, tenantResolutionMiddleware, tenantHeaderSchema } from '@intterra/http';
import { QueryBuilder } from '@intterra/http/filters/filter';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import {
  incidentSchema,
  createIncidentRequestSchema,
  incidentDetailsSchema,
  incidentListResponseSchema,
  incidentListQuerySchema,
} from '../schemas/incidents.schema';
import { transformIncidentToDTO, transformIncidentDetailsToDTO, transformIncidentListToDTO } from '@app/dtos';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Point } from 'geojson';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import type { IncidentListQuery, IncidentListSortField } from '@domain/interfaces';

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
function transformCreateIncidentDTOToPayload(dto: CreateIncidentRequestDTO): CreateIncidentServicePayload {
  return {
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

  // === Get Incident List ===
  fastify.get<{
    Querystring: Static<typeof incidentListQuerySchema>;
  }>(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Get list of incidents',
        description: 'Retrieves a paginated list of incidents with filtering and search.',
        tags: ['Incident'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        querystring: incidentListQuerySchema,
        response: {
          200: incidentListResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'incident:read',
              resource: (req: FastifyRequest): Resource => describeResource(req, 'incident', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const queryParams = request.query;

      const queryBuilder = new QueryBuilder({
        allowedSortFields: ['name', 'startedAt', 'endedAt', 'createdAt', 'updatedAt'],
        allowedFilterFields: ['incidentStatus', 'incidentTypeId', 'agencyIds', 'isPublic', 'startDate', 'search'],
        defaultPage: 1,
        defaultLimit: 20,
        maxLimit: 100,
      });

      const processedQuery = queryBuilder.build(queryParams);

      const query: IncidentListQuery = {
        tenantId: resolvedTenantId,
        pagination: processedQuery.pagination,
        filters: processedQuery.filters,
      };

      if (processedQuery.sort) {
        query.sort = {
          field: processedQuery.sort.field as IncidentListSortField,
          direction: processedQuery.sort.direction,
        };
      }

      const result = await incidentService.getIncidentList(query, principal);
      const transformedResult = transformIncidentListToDTO(result);

      return reply.status(200).send(transformedResult);
    },
  );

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
              resource: (req: FastifyRequest): Resource => describeResource(req, 'incident', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;

      const payload = transformCreateIncidentDTOToPayload(request.body);
      const result = await incidentService.createIncident(payload, resolvedTenantId, principal);

      return reply.code(201).send(transformIncidentToDTO(result));
    },
  );

  // === Get Incident Details ===
  fastify.get<{
    Params: { id: string };
  }>(
    '/:id/details',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Get incident details',
        description:
          'Retrieves detailed information about an incident including county details, agency details, command team, wildfire metadata, and perimeters.',
        tags: ['Incident'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
        response: {
          200: incidentDetailsSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'incident:read',
              resource: (req: FastifyRequest): Resource => describeResource(req, 'incident', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { id } = request.params;

      const incidentId = new UUID(id);
      const result = await incidentService.getIncidentDetails(incidentId, resolvedTenantId, principal);

      return reply.code(200).send(transformIncidentDetailsToDTO(result));
    },
  );

  // === Publish Incident ===
  fastify.post<{
    Params: { id: string };
  }>(
    '/:id/publish',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Publish a public incident',
        description:
          'Publishes a public incident to Azure Service Bus Queue for processing. Only incidents marked as public can be published.',
        tags: ['Incident'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
        response: {
          204: Type.Null({ description: 'Incident successfully published' }),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'incident:publish',
              resource: (req: FastifyRequest): Resource => describeResource(req, 'incident', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { id } = request.params;

      const incidentId = new UUID(id);
      await incidentService.publishIncident(incidentId, resolvedTenantId, principal);

      return reply.code(204).send();
    },
  );
};

export default incidentRoutes;
