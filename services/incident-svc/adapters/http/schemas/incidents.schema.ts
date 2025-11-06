import { Type } from '@sinclair/typebox';
import { createEntitySchema, pointSchema } from '@intterra/http';
import { countySchema } from './county.schema';
import { wildfireMetadataSchema } from './wildfire-metadata.schema';
import { perimeterSchema } from './perimeter.schema';
import { agencySchema } from './agency.schema';
import { commandTeamSchema } from './command-team.schema';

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
});

export const incidentDetailsSchema = createEntitySchema(incidentDetailsAttributes);
