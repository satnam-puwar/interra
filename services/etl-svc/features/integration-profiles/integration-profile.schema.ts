import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';
import {
  dataSourceTypeSchema,
  databaseConfigSchema,
  webServiceConfigSchema,
  esriConfigSchema,
  fileLocationConfigSchema,
} from '@src/domain/schemas/data-source.schemas';
import { scheduleTypeSchema, scheduleConfigSchema } from '@src/domain/schemas/schedule.schemas';

export const integrationProfileTypeEnum = Type.Literal('cloud_pull');

export const targetEntityTypeEnum = Type.Union([
  Type.Literal('cad'),
  Type.Literal('attachment'),
  Type.Literal('incident'),
]);

/**
 * Data source config union using discriminated union pattern
 * Matches domain entity DataSourceConfig type
 */
export const dataSourceConfigSchema = Type.Union([
  databaseConfigSchema,
  webServiceConfigSchema,
  esriConfigSchema,
  fileLocationConfigSchema,
]);

export const integrationProfileSchema = Type.Object(
  {
    id: Type.String({ format: 'uuid' }),
    tenantId: Type.String({ format: 'uuid' }),
    type: integrationProfileTypeEnum,
    isActive: Type.Boolean(),
    targetEntityType: Type.Union([targetEntityTypeEnum, Type.Null()]),
    shouldBatchEntities: Type.Boolean(),
    // Cloud Pull fields
    profileName: Type.Union([Type.String(), Type.Null()]),
    dataSourceType: Type.Union([dataSourceTypeSchema, Type.Null()]),
    dataSourceConfig: Type.Union([dataSourceConfigSchema, Type.Null()]),
    scheduleType: Type.Union([scheduleTypeSchema, Type.Null()]),
    scheduleConfig: Type.Union([scheduleConfigSchema, Type.Null()]),
    workflowId: Type.Union([Type.String(), Type.Null()]),
    scheduleId: Type.Union([Type.String(), Type.Null()]),
    createdAt: Type.String({ format: 'date-time' }),
    updatedAt: Type.String({ format: 'date-time' }),
  },
  { additionalProperties: false },
);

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
  targetEntityType: Type.Optional(targetEntityTypeEnum),
  shouldBatchEntities: Type.Optional(Type.Boolean()),
  // Cloud Pull fields
  profileName: Type.Optional(Type.String({ minLength: 1, maxLength: 255 })),
  dataSourceType: Type.Optional(dataSourceTypeSchema),
  dataSourceConfig: Type.Optional(dataSourceConfigSchema),
  scheduleType: Type.Optional(scheduleTypeSchema),
  scheduleConfig: Type.Optional(scheduleConfigSchema),
});

export const updateIntegrationProfileRequestSchema = Type.Object({
  type: Type.Optional(integrationProfileTypeEnum),
  tenantId: Type.Optional(Type.String({ format: 'uuid' })),
  isActive: Type.Optional(Type.Boolean()),
  targetEntityType: Type.Optional(targetEntityTypeEnum),
  shouldBatchEntities: Type.Optional(Type.Boolean()),
  // Cloud Pull fields
  profileName: Type.Optional(Type.String({ minLength: 1, maxLength: 255 })),
  dataSourceType: Type.Optional(dataSourceTypeSchema),
  dataSourceConfig: Type.Optional(dataSourceConfigSchema),
  scheduleType: Type.Optional(scheduleTypeSchema),
  scheduleConfig: Type.Optional(scheduleConfigSchema),
});

export const listIntegrationProfilesQuerySchema = Type.Object({
  page: Type.Optional(Type.Number({ minimum: 1 })),
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 1000 })),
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
export type TargetEntityType = Static<typeof targetEntityTypeEnum>;
