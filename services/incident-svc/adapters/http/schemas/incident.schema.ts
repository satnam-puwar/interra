import { Type } from '@sinclair/typebox';
import { createEntitySchema } from '@intterra/http';

const incidentAttributes = Type.Object({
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
  geom: Type.Union([Type.Unknown(), Type.Null()]),
  isPublic: Type.Boolean(),
  hasAttachments: Type.Boolean(),
  parentIncidentId: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
  hyperlinks: Type.Union([Type.Array(Type.Unknown()), Type.Null()]),
});

export const incidentSchema = createEntitySchema(incidentAttributes);

export const createIncidentRequestSchema = Type.Object({
  name: Type.String({ minLength: 1 }),
  description: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  incidentTypeId: Type.String({ format: 'uuid' }),
  incidentSubTypeId: Type.Optional(Type.Union([Type.String({ format: 'uuid' }), Type.Null()])),
  incidentStatus: Type.String({ format: 'uuid' }),
  state: Type.String({ minLength: 1 }),
  counties: Type.Optional(Type.Union([Type.Array(Type.String()), Type.Null()])),
  startedAt: Type.String({ format: 'date-time' }),
  endedAt: Type.Optional(Type.Union([Type.String({ format: 'date-time' }), Type.Null()])),
  workspaceId: Type.Optional(Type.Union([Type.String({ format: 'uuid' }), Type.Null()])),
  incidentCommandTeam: Type.Optional(Type.Union([Type.String({ format: 'uuid' }), Type.Null()])),
  adminUnits: Type.Optional(Type.Union([Type.Array(Type.String()), Type.Null()])),
  locationDescription: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  geom: Type.Optional(Type.Union([Type.Unknown(), Type.Null()])),
  isPublic: Type.Optional(Type.Boolean()),
  hasAttachments: Type.Optional(Type.Boolean()),
  parentIncidentId: Type.Optional(Type.Union([Type.String({ format: 'uuid' }), Type.Null()])),
  hyperlinks: Type.Optional(Type.Union([Type.Array(Type.Unknown()), Type.Null()])),
});
