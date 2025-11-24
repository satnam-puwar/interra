import { Type } from '@sinclair/typebox';
import { createEntitySchema, pointSchema, polygonSchema } from '@intterra/http';
import { countySchema } from './county.schema';
import { wildfireMetadataSchema } from './wildfire-metadata.schema';
import { perimeterSchema } from './perimeter.schema';
import { agencySchema } from './agency.schema';
import { commandTeamSchema } from './command-team.schema';
import { resourceUrlSchema } from './resource-url.schema';
import { incidentStatusSchema } from './incident-status.schema';
import { incidentTypeSchema } from './incident-type.schema';
import type { Point, Polygon } from 'geojson';

const incidentAttributes = Type.Object({
  tenantId: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Optional(Type.String()),
  incidentTypeId: Type.String({ format: 'uuid' }),
  incidentSubTypeId: Type.Optional(Type.String({ format: 'uuid' })),
  incidentStatus: Type.String({ format: 'uuid' }),
  state: Type.String(),
  counties: Type.Optional(Type.Array(Type.String())),
  startedAt: Type.String({ format: 'date-time' }),
  endedAt: Type.Optional(Type.String({ format: 'date-time' })),
  workspaceId: Type.Optional(Type.String({ format: 'uuid' })),
  incidentCommandTeam: Type.Optional(Type.String({ format: 'uuid' })),
  adminUnits: Type.Optional(Type.Array(Type.String())),
  locationDescription: Type.Optional(Type.String()),
  geom: Type.Optional(pointSchema),
  isPublic: Type.Boolean(),
  hasAttachments: Type.Boolean(),
  parentIncidentId: Type.Optional(Type.String({ format: 'uuid' })),
  hyperlinks: Type.Optional(Type.Array(Type.Unknown())),
});

export const incidentSchema = createEntitySchema(incidentAttributes);

export const createIncidentRequestSchema = Type.Object({
  name: Type.String({ minLength: 1 }),
  description: Type.Optional(Type.String()),
  incidentTypeId: Type.String({ format: 'uuid' }),
  incidentSubTypeId: Type.Optional(Type.String({ format: 'uuid' })),
  incidentStatus: Type.String({ format: 'uuid' }),
  state: Type.String({ minLength: 1 }),
  counties: Type.Optional(Type.Array(Type.String())),
  startedAt: Type.String({ format: 'date-time' }),
  endedAt: Type.Optional(Type.String({ format: 'date-time' })),
  workspaceId: Type.Optional(Type.String({ format: 'uuid' })),
  incidentCommandTeam: Type.Optional(Type.String({ format: 'uuid' })),
  adminUnits: Type.Optional(Type.Array(Type.String())),
  locationDescription: Type.Optional(Type.String()),
  geom: Type.Optional(pointSchema),
  isPublic: Type.Optional(Type.Boolean()),
  hasAttachments: Type.Optional(Type.Boolean()),
  parentIncidentId: Type.Optional(Type.String({ format: 'uuid' })),
  hyperlinks: Type.Optional(Type.Array(Type.Unknown())),
});

const incidentDetailsAttributes = Type.Object({
  tenantId: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Optional(Type.String()),
  incidentTypeId: Type.String({ format: 'uuid' }),
  incidentSubTypeId: Type.Optional(Type.String({ format: 'uuid' })),
  incidentStatus: Type.String({ format: 'uuid' }),
  state: Type.String(),
  counties: Type.Optional(Type.Array(Type.String())),
  startedAt: Type.String({ format: 'date-time' }),
  endedAt: Type.Optional(Type.String({ format: 'date-time' })),
  workspaceId: Type.Optional(Type.String({ format: 'uuid' })),
  incidentCommandTeam: Type.Optional(Type.String({ format: 'uuid' })),
  adminUnits: Type.Optional(Type.Array(Type.String())),
  locationDescription: Type.Optional(Type.String()),
  geom: Type.Optional(Type.Optional(Type.Unknown())),
  isPublic: Type.Boolean(),
  hasAttachments: Type.Boolean(),
  parentIncidentId: Type.Optional(Type.String({ format: 'uuid' })),
  hyperlinks: Type.Optional(Type.Array(Type.Unknown())),
  countyDetails: Type.Array(countySchema),
  agencyDetails: Type.Array(agencySchema),
  commandTeamDetails: Type.Optional(commandTeamSchema),
  wildfireMetadata: Type.Optional(wildfireMetadataSchema),
  perimeters: Type.Array(perimeterSchema),
  resourceUrls: Type.Array(resourceUrlSchema),
});

export const incidentDetailsSchema = createEntitySchema(incidentDetailsAttributes);

export const updateIncidentRequestSchema = Type.Object({
  // Core incident fields
  name: Type.Optional(Type.String({ minLength: 1 })),
  description: Type.Optional(Type.String()),
  incidentTypeId: Type.Optional(Type.String({ format: 'uuid' })),
  incidentSubTypeId: Type.Optional(Type.String({ format: 'uuid' })),
  incidentStatus: Type.Optional(Type.String({ format: 'uuid' })),
  state: Type.Optional(Type.String({ minLength: 1 })),
  startedAt: Type.Optional(Type.String({ format: 'date-time' })),
  endedAt: Type.Optional(Type.String({ format: 'date-time' })),
  workspaceId: Type.Optional(Type.String({ format: 'uuid' })),
  incidentCommandTeam: Type.Optional(Type.String({ format: 'uuid' })),
  locationDescription: Type.Optional(Type.String()),
  geom: Type.Optional(pointSchema),
  isPublic: Type.Optional(Type.Boolean()),
  hasAttachments: Type.Optional(Type.Boolean()),
  parentIncidentId: Type.Optional(Type.String({ format: 'uuid' })),
  hyperlinks: Type.Optional(Type.Array(Type.Unknown())),
  imageUrls: Type.Optional(Type.Array(Type.String())),

  // Related entities
  countyIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  agencyIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),

  // Wildfire metadata
  wildfireMetadata: Type.Optional(
    Type.Object({
      cause: Type.Optional(Type.String({ format: 'uuid' })),
      acresBurned: Type.Optional(Type.Number()),
      fuelType: Type.Optional(Type.String()),
      containmentPercentage: Type.Optional(Type.Number({ minimum: 0, maximum: 100 })),
      expectedFullContainmentDate: Type.Optional(Type.String({ format: 'date-time' })),
      controlDate: Type.Optional(Type.String({ format: 'date-time' })),
    }),
  ),

  // Perimeter data
  perimeter: Type.Optional(
    Type.Object({
      name: Type.Optional(Type.String()),
      description: Type.Optional(Type.String()),
      active: Type.Optional(Type.Boolean()),
      affectedArea: Type.Optional(Type.Number()),
      affectedAreaUnitOfMeasure: Type.Optional(Type.String()),
      geom: Type.Optional(polygonSchema),
    }),
  ),

  // Resource URLs to add
  resourceUrls: Type.Optional(
    Type.Array(
      Type.Object({
        name: Type.String({ minLength: 1 }),
        link: Type.String({ minLength: 1 }),
      }),
    ),
  ),
});

const incidentListItemAttributes = Type.Object({
  name: Type.String(),
  description: Type.Optional(Type.String()),
  incidentStatus: incidentStatusSchema,
  incidentType: incidentTypeSchema,
  state: Type.String(),
  startedAt: Type.String({ format: 'date-time' }),
  endedAt: Type.Optional(Type.String({ format: 'date-time' })),
  isPublic: Type.Boolean(),
  locationDescription: Type.Optional(Type.String()),
  geom: Type.Optional(pointSchema),
  agencies: Type.Array(agencySchema),
});

export const incidentListItemSchema = createEntitySchema(incidentListItemAttributes);

export const incidentListResponseSchema = Type.Object({
  incidents: Type.Array(incidentListItemSchema),
  pagination: Type.Object({
    total: Type.Number(),
    page: Type.Number(),
    limit: Type.Number(),
  }),
});

export const incidentListQuerySchema = Type.Object({
  page: Type.Optional(Type.Number({ minimum: 1, default: 1 })),
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 20 })),
  search: Type.Optional(Type.String()),
  incidentStatus: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  incidentTypeId: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  agencyIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  isPublic: Type.Optional(Type.Boolean()),
  startDate: Type.Optional(Type.String({ format: 'date-time' })),
  sortBy: Type.Optional(
    Type.Union([
      Type.Literal('name'),
      Type.Literal('startedAt'),
      Type.Literal('endedAt'),
      Type.Literal('createdAt'),
      Type.Literal('updatedAt'),
    ]),
  ),
  sortDir: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),
});

// TypeScript interface for UpdateIncidentRequestDTO
export interface UpdateIncidentRequestDTO {
  // Core incident fields
  name?: string;
  description?: string;
  incidentTypeId?: string;
  incidentSubTypeId?: string;
  incidentStatus?: string;
  state?: string;
  startedAt?: string;
  endedAt?: string;
  workspaceId?: string;
  incidentCommandTeam?: string;
  locationDescription?: string;
  geom?: Point;
  isPublic?: boolean;
  hasAttachments?: boolean;
  parentIncidentId?: string;
  hyperlinks?: unknown[];
  imageUrls?: string[];

  // Related entities
  countyIds?: string[];
  agencyIds?: string[];

  // Wildfire metadata
  wildfireMetadata?: {
    cause?: string;
    acresBurned?: number;
    fuelType?: string;
    containmentPercentage?: number;
    expectedFullContainmentDate?: string;
    controlDate?: string;
  };

  // Perimeter data
  perimeter?: {
    name?: string;
    description?: string;
    active?: boolean;
    affectedArea?: number;
    affectedAreaUnitOfMeasure?: string;
    geom?: Polygon;
  };

  // Resource URLs to add
  resourceUrls?: Array<{
    name: string;
    link: string;
  }>;
}
