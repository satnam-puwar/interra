import { Type, Static } from '@sinclair/typebox';

export const integrationProfileTypeEnum = Type.Union([
  Type.Literal('configurable'),
  Type.Literal('incidents'),
]);

export const configurableDestinationEnum = Type.Union([
  Type.Literal('incident'),
  Type.Literal('map_object'),
  Type.Literal('fire_hydrant'),
  Type.Literal('building_perimeter'),
]);

export const integrationProfileSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  tenantId: Type.String({ format: 'uuid' }),
  type: integrationProfileTypeEnum,
  isActive: Type.Boolean(),
  credentials: Type.Record(Type.String(), Type.Unknown()),
  connectionSettings: Type.Union([Type.Record(Type.String(), Type.Unknown()), Type.Null()]),
  destination: Type.Union([Type.String(), Type.Null()]),
  triggerIntervalSeconds: Type.Union([Type.Number(), Type.Null()]),
  triggerCronSchedule: Type.Union([Type.String(), Type.Null()]),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});

export const integrationProfileWithWorkflowConfigSchema = Type.Intersect([
  integrationProfileSchema,
  Type.Object({
    workflowConfig: Type.Record(Type.String(), Type.Unknown()),
  }),
]);

export const createIntegrationProfileRequestSchema = Type.Object({
  type: integrationProfileTypeEnum,
  tenantId: Type.Optional(Type.String({ format: 'uuid' })),
  isActive: Type.Optional(Type.Boolean()),
  credentials: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  connectionSettings: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  destination: Type.Optional(configurableDestinationEnum),
  triggerIntervalSeconds: Type.Optional(Type.Number({ minimum: 1 })),
  triggerCronSchedule: Type.Optional(Type.String()),
});

export const updateIntegrationProfileRequestSchema = Type.Object({
  type: Type.Optional(integrationProfileTypeEnum),
  tenantId: Type.Optional(Type.String({ format: 'uuid' })),
  isActive: Type.Optional(Type.Boolean()),
  credentials: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  connectionSettings: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  destination: Type.Optional(configurableDestinationEnum),
  triggerIntervalSeconds: Type.Optional(Type.Number({ minimum: 1 })),
  triggerCronSchedule: Type.Optional(Type.String()),
});

export const listIntegrationProfilesQuerySchema = Type.Object({
  page: Type.Optional(Type.Number({ minimum: 1 })),
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 100 })),
  type: Type.Optional(Type.String()),
  isActive: Type.Optional(Type.Boolean()),
});

export const createIntegrationProfileResponseSchema = Type.Object({
  profile: integrationProfileSchema,
});

export const getIntegrationProfileResponseSchema = Type.Object({
  profile: integrationProfileWithWorkflowConfigSchema,
});

export const listIntegrationProfilesResponseSchema = Type.Object({
  profiles: Type.Array(integrationProfileSchema),
  total: Type.Number(),
  page: Type.Number(),
  limit: Type.Number(),
});

export const updateIntegrationProfileResponseSchema = Type.Object({
  profile: integrationProfileSchema,
});

export const deleteIntegrationProfileResponseSchema = Type.Object({
  success: Type.Boolean(),
});

export type IntegrationProfileType = Static<typeof integrationProfileTypeEnum>;
export type ConfigurableDestination = Static<typeof configurableDestinationEnum>;
