import { Type, Static } from '@sinclair/typebox';
import {
  dataSourceTypeEnum,
  scheduleTypeEnum,
  databaseConfigSchema,
  webServiceConfigSchema,
  esriConfigSchema,
  fileLocationConfigSchema,
  scheduleConfigSchema,
} from './cloud-pull.schema';

export const integrationProfileTypeEnum = Type.Literal('cloud_pull');

export const destinationServiceEnum = Type.Literal('cad');

export const integrationProfileSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  tenantId: Type.String({ format: 'uuid' }),
  type: integrationProfileTypeEnum,
  isActive: Type.Boolean(),
  credentials: Type.Record(Type.String(), Type.Unknown()),
  destinationService: Type.Union([destinationServiceEnum, Type.Null()]),
  // Cloud Pull fields
  profileName: Type.Union([Type.String(), Type.Null()]),
  dataSourceType: Type.Union([dataSourceTypeEnum, Type.Null()]),
  dbConfig: Type.Union([databaseConfigSchema, Type.Null()]),
  webServiceConfig: Type.Union([webServiceConfigSchema, Type.Null()]),
  esriConfig: Type.Union([esriConfigSchema, Type.Null()]),
  fileLocationConfig: Type.Union([fileLocationConfigSchema, Type.Null()]),
  scheduleType: Type.Union([scheduleTypeEnum, Type.Null()]),
  scheduleConfig: Type.Union([scheduleConfigSchema, Type.Null()]),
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
  destinationService: Type.Optional(destinationServiceEnum),
  // Cloud Pull fields
  profileName: Type.Optional(Type.String({ minLength: 1, maxLength: 255 })),
  dataSourceType: Type.Optional(dataSourceTypeEnum),
  dbConfig: Type.Optional(databaseConfigSchema),
  webServiceConfig: Type.Optional(webServiceConfigSchema),
  esriConfig: Type.Optional(esriConfigSchema),
  fileLocationConfig: Type.Optional(fileLocationConfigSchema),
  scheduleType: Type.Optional(scheduleTypeEnum),
  scheduleConfig: Type.Optional(scheduleConfigSchema),
});

export const updateIntegrationProfileRequestSchema = Type.Object({
  type: Type.Optional(integrationProfileTypeEnum),
  tenantId: Type.Optional(Type.String({ format: 'uuid' })),
  isActive: Type.Optional(Type.Boolean()),
  credentials: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  destinationService: Type.Optional(destinationServiceEnum),
  // Cloud Pull fields
  profileName: Type.Optional(Type.String({ minLength: 1, maxLength: 255 })),
  dataSourceType: Type.Optional(dataSourceTypeEnum),
  dbConfig: Type.Optional(databaseConfigSchema),
  webServiceConfig: Type.Optional(webServiceConfigSchema),
  esriConfig: Type.Optional(esriConfigSchema),
  fileLocationConfig: Type.Optional(fileLocationConfigSchema),
  scheduleType: Type.Optional(scheduleTypeEnum),
  scheduleConfig: Type.Optional(scheduleConfigSchema),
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
export type DestinationService = Static<typeof destinationServiceEnum>;
