import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas, tenantResolutionMiddleware, tenantHeaderSchema } from '@intterra/http';
import { QueryBuilder } from '@intterra/http/filters/filter';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import {
  incidentSchema,
  createIncidentRequestSchema,
  incidentDetailsSchema,
  updateIncidentRequestSchema,
  incidentListResponseSchema,
  incidentListQuerySchema,
  type UpdateIncidentRequestDTO,
} from '../schemas/incidents.schema';
import { transformIncidentToDTO, transformIncidentDetailsToDTO, transformIncidentListToDTO } from '@app/dtos';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import type { UpdateIncidentPayload, IncidentListQuery, IncidentListSortField } from '@domain/interfaces';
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

// Transform HTTP DTO to service payload for update - lives in the route layer
function transformUpdateIncidentDTOToPayload(dto: UpdateIncidentRequestDTO): UpdateIncidentPayload {
  const payload: UpdateIncidentPayload = {};

  // Core incident fields
  if (dto.name !== undefined) payload.name = dto.name;
  if (dto.description !== undefined) payload.description = dto.description;
  if (dto.incidentTypeId !== undefined) payload.incidentTypeId = new UUID(dto.incidentTypeId);
  if (dto.incidentSubTypeId !== undefined) payload.incidentSubTypeId = new UUID(dto.incidentSubTypeId);
  if (dto.incidentStatus !== undefined) payload.incidentStatus = new UUID(dto.incidentStatus);
  if (dto.state !== undefined) payload.state = dto.state;
  if (dto.startedAt !== undefined) payload.startedAt = new Date(dto.startedAt);
  if (dto.endedAt !== undefined) payload.endedAt = new Date(dto.endedAt);
  if (dto.workspaceId !== undefined) payload.workspaceId = new UUID(dto.workspaceId);
  if (dto.incidentCommandTeam !== undefined) payload.incidentCommandTeam = new UUID(dto.incidentCommandTeam);
  if (dto.locationDescription !== undefined) payload.locationDescription = dto.locationDescription;
  if (dto.geom !== undefined) payload.geom = dto.geom;
  if (dto.isPublic !== undefined) payload.isPublic = dto.isPublic;
  if (dto.hasAttachments !== undefined) payload.hasAttachments = dto.hasAttachments;
  if (dto.parentIncidentId !== undefined) payload.parentIncidentId = new UUID(dto.parentIncidentId);
  if (dto.hyperlinks !== undefined) payload.hyperlinks = dto.hyperlinks;
  if (dto.imageUrls !== undefined) payload.imageUrls = dto.imageUrls;

  // Related entities
  if (dto.countyIds !== undefined) {
    payload.countyIds = dto.countyIds.map(id => new UUID(id));
  }
  if (dto.agencyIds !== undefined) {
    payload.agencyIds = dto.agencyIds.map(id => new UUID(id));
  }

  // Wildfire metadata
  if (dto.wildfireMetadata !== undefined) {
    payload.wildfireMetadata = {};
    if (dto.wildfireMetadata.cause !== undefined) {
      payload.wildfireMetadata.cause = new UUID(dto.wildfireMetadata.cause);
    }
    if (dto.wildfireMetadata.acresBurned !== undefined) {
      payload.wildfireMetadata.acresBurned = dto.wildfireMetadata.acresBurned;
    }
    if (dto.wildfireMetadata.fuelType !== undefined) {
      payload.wildfireMetadata.fuelType = dto.wildfireMetadata.fuelType;
    }
    if (dto.wildfireMetadata.containmentPercentage !== undefined) {
      payload.wildfireMetadata.containmentPercentage = dto.wildfireMetadata.containmentPercentage;
    }
    if (dto.wildfireMetadata.expectedFullContainmentDate !== undefined) {
      payload.wildfireMetadata.expectedFullContainmentDate = new Date(dto.wildfireMetadata.expectedFullContainmentDate);
    }
    if (dto.wildfireMetadata.controlDate !== undefined) {
      payload.wildfireMetadata.controlDate = new Date(dto.wildfireMetadata.controlDate);
    }
  }

  // Perimeter
  if (dto.perimeter !== undefined) {
    payload.perimeter = dto.perimeter;
  }

  // Resource URLs
  if (dto.resourceUrls !== undefined) {
    payload.resourceUrls = dto.resourceUrls;
  }

  return payload;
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

  // === Update Incident ===
  fastify.patch<{
    Params: { id: string };
    Body: UpdateIncidentRequestDTO;
  }>(
    '/:id',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Update an incident',
        description:
          'Updates an incident with the provided details. All fields are optional. Can update core incident fields, agencies, counties, wildfire metadata, perimeters, and resource URLs.',
        tags: ['Incident'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
        body: updateIncidentRequestSchema,
        response: {
          200: incidentSchema,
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
              action: 'incident:update',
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
      const payload = transformUpdateIncidentDTOToPayload(request.body);
      const result = await incidentService.updateIncident(incidentId, payload, resolvedTenantId, principal);

      return reply.code(200).send(transformIncidentToDTO(result));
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
          'Retrieves detailed information about an incident including county details, agency details, command team, wildfire metadata, perimeters, and resource URLs.',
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
