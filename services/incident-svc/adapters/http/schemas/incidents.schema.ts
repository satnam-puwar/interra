import { Type } from '@sinclair/typebox';
import { createEntitySchema, pointSchema } from '@intterra/http';
import { countyDetailsSchema } from './county.schema';
import { agencyDetailsSchema } from './agency.schema';
import { commandTeamDetailsSchema } from './command-team.schema';
import { wildfireMetadataSchema } from './wildfire-metadata.schema';
import { perimeterSchema } from './perimeter.schema';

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
  description: Type.Union([Type.String(), Type.Null()]),
  incidentTypeId: Type.String({ format: 'uuid' }),
  incidentSubTypeId: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
  incidentStatus: Type.String({ format: 'uuid' }),
  state: Type.String(),
  counties: Type.Union([Type.Array(Type.String()), Type.Null()]),
  startedAt: Type.String({ format: 'date-time' }),
  endedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  workspaceId: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
  incidentCommandTeam: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
  adminUnits: Type.Union([Type.Array(Type.String()), Type.Null()]),
  locationDescription: Type.Union([Type.String(), Type.Null()]),
  geom: Type.Optional(Type.Union([Type.Unknown(), Type.Null()])),
  isPublic: Type.Boolean(),
  hasAttachments: Type.Boolean(),
  parentIncidentId: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
  hyperlinks: Type.Union([Type.Array(Type.Unknown()), Type.Null()]),
  countyDetails: Type.Array(countyDetailsSchema),
  agencyDetails: Type.Array(agencyDetailsSchema),
  commandTeamDetails: Type.Union([commandTeamDetailsSchema, Type.Null()]),
  wildfireMetadata: Type.Union([wildfireMetadataSchema, Type.Null()]),
  perimeters: Type.Array(perimeterSchema),
});

export const incidentDetailsSchema = createEntitySchema(incidentDetailsAttributes);
