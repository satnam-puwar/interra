import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  tenantResolutionMiddleware,
  tenantHeaderSchema,
} from '@intterra/http';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import {
  incidentSchema,
  createIncidentRequestSchema,
  incidentDetailsSchema,
  incidentListResponseSchema,
  incidentListQuerySchema,
} from '../schemas/incidents.schema';
import {
  transformIncidentToDTO,
  transformIncidentDetailsToDTO,
  transformIncidentListToDTO,
} from '@app/dtos';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Point } from 'geojson';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';

type IncidentListSortField = 'name' | 'startedAt' | 'endedAt' | 'createdAt' | 'updatedAt';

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
function transformCreateIncidentDTOToPayload(
  dto: CreateIncidentRequestDTO,
): CreateIncidentServicePayload {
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
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'incident', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const queryParams = request.query;

      // Build query object
      const query: {
        tenantId: UUID;
        pagination: { page: number; limit: number };
        filters?: Record<string, unknown>;
        sort?: { field: IncidentListSortField; direction: 'asc' | 'desc' };
      } = {
        tenantId: resolvedTenantId,
        pagination: {
          page: queryParams.page ?? 1,
          limit: queryParams.limit ?? 20,
        },
      };

      // Build filters object
      const filters: Record<string, unknown> = {};

      if (queryParams.incidentStatus !== undefined) {
        filters.incidentStatus = queryParams.incidentStatus;
      }

      if (queryParams.incidentTypeId !== undefined) {
        filters.incidentTypeId = queryParams.incidentTypeId;
      }

      if (queryParams.agencyIds !== undefined) {
        filters.agencyIds = queryParams.agencyIds;
      }

      if (queryParams.isPublic !== undefined) {
        filters.isPublic = queryParams.isPublic;
      }

      if (queryParams.startDate !== undefined) {
        filters.startDate = queryParams.startDate;
      }

      if (queryParams.search !== undefined) {
        filters.search = queryParams.search;
      }

      // Add filters to query if any exist
      if (Object.keys(filters).length > 0) {
        query.filters = filters;
      }

      // Build sort object
      if (queryParams.sortBy !== undefined) {
        query.sort = {
          field: queryParams.sortBy as IncidentListSortField,
          direction: queryParams.sortDir ?? 'desc',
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
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'incident', SERVICE_NAME),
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
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'incident', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { id } = request.params;

      const incidentId = new UUID(id);
      const result = await incidentService.getIncidentDetails(
        incidentId,
        resolvedTenantId,
        principal,
      );

      return reply.code(200).send(transformIncidentDetailsToDTO(result));
    },
  );
};

export default incidentRoutes;
