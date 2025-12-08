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
import type {
  IntegrationProfile,
  DatabaseConfig,
  WebServiceConfig,
  ESRIConfig,
  FileLocationConfig,
  ScheduleConfig,
} from '@src/domain/entities/integration-profile.entity';

export const integrationProfileTypeEnum = Type.Literal('cloud_pull');

export const targetEntityTypeEnum = Type.Literal('incident');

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
    workflowConfig: Type.Union([Type.Record(Type.String(), Type.Unknown()), Type.Null()]),
  }),
]);

/**
 * Discriminated union for data source in create request.
 * dataSourceType and dataSourceConfig must be provided together.
 */
const databaseDataSourceSchema = Type.Object({
  dataSourceType: Type.Literal('database'),
  dataSourceConfig: databaseConfigSchema,
});

const webServiceDataSourceSchema = Type.Object({
  dataSourceType: Type.Literal('web_service'),
  dataSourceConfig: webServiceConfigSchema,
});

const esriServiceDataSourceSchema = Type.Object({
  dataSourceType: Type.Literal('esri_service'),
  dataSourceConfig: esriConfigSchema,
});

const fileLocationDataSourceSchema = Type.Object({
  dataSourceType: Type.Literal('file_location'),
  dataSourceConfig: fileLocationConfigSchema,
});

const dataSourceUnionSchema = Type.Union([
  databaseDataSourceSchema,
  webServiceDataSourceSchema,
  esriServiceDataSourceSchema,
  fileLocationDataSourceSchema,
]);

/**
 * Discriminated union for schedule in create request.
 * scheduleType and scheduleConfig must be provided together.
 */
const intervalScheduleSchema = Type.Object({
  scheduleType: Type.Literal('interval'),
  scheduleConfig: scheduleConfigSchema,
});

const specificTimeScheduleSchema = Type.Object({
  scheduleType: Type.Literal('specific_time'),
  scheduleConfig: scheduleConfigSchema,
});

const oneTimeScheduleSchema = Type.Object({
  scheduleType: Type.Literal('one_time'),
  scheduleConfig: scheduleConfigSchema,
});

const noScheduleSchema = Type.Object({
  scheduleType: Type.Optional(Type.Undefined()),
  scheduleConfig: Type.Optional(Type.Undefined()),
});

const scheduleUnionSchema = Type.Union([
  intervalScheduleSchema,
  specificTimeScheduleSchema,
  oneTimeScheduleSchema,
  noScheduleSchema,
]);

/**
 * Base fields for create request (non-discriminated union fields)
 */
const createBaseFieldsSchema = Type.Object({
  type: integrationProfileTypeEnum,
  tenantId: Type.Optional(Type.String({ format: 'uuid' })),
  isActive: Type.Optional(Type.Boolean()),
  targetEntityType: Type.Optional(targetEntityTypeEnum),
  profileName: Type.Optional(Type.String({ minLength: 1, maxLength: 255 })),
});

/**
 * Create integration profile request schema.
 * Uses discriminated unions for dataSource and schedule.
 * Note: TypeBox Intersect with Union doesn't expose properties correctly at TS level,
 * so we define explicit types for the route handler.
 */
export const createIntegrationProfileRequestSchema = Type.Intersect([
  createBaseFieldsSchema,
  dataSourceUnionSchema,
  Type.Union([scheduleUnionSchema, Type.Object({})]),
]);

/**
 * TypeScript type for the create request body.
 * Explicitly typed to handle discriminated unions properly.
 */
export type CreateIntegrationProfileRequest = Static<typeof createBaseFieldsSchema> &
  Static<typeof dataSourceUnionSchema> &
  (
    | { scheduleType: 'interval'; scheduleConfig: Static<typeof scheduleConfigSchema> }
    | { scheduleType: 'specific_time'; scheduleConfig: Static<typeof scheduleConfigSchema> }
    | { scheduleType: 'one_time'; scheduleConfig: Static<typeof scheduleConfigSchema> }
    | { scheduleType?: undefined; scheduleConfig?: undefined }
  );

export const updateIntegrationProfileRequestSchema = Type.Object({
  type: Type.Optional(integrationProfileTypeEnum),
  tenantId: Type.Optional(Type.String({ format: 'uuid' })),
  isActive: Type.Optional(Type.Boolean()),
  targetEntityType: Type.Optional(targetEntityTypeEnum),
  profileName: Type.Optional(Type.String({ minLength: 1, maxLength: 255 })),
  dataSourceType: Type.Optional(dataSourceTypeSchema),
  dataSourceConfig: Type.Optional(dataSourceConfigSchema),
  scheduleType: Type.Optional(scheduleTypeSchema),
  scheduleConfig: Type.Optional(scheduleConfigSchema),
});

export const listIntegrationProfilesQuerySchema = Type.Object({
  page: Type.Optional(Type.Number({ minimum: 1 })),
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 1000 })),
  type: Type.Optional(integrationProfileTypeEnum),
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

// DTO types and mappers
export interface IntegrationProfileResponseDTO {
  id: string;
  tenantId: string;
  type: string;
  isActive: boolean;
  targetEntityType: string | null;
  profileName: string | null;
  dataSourceType: string | null;
  dataSourceConfig: DatabaseConfig | WebServiceConfig | ESRIConfig | FileLocationConfig | null;
  scheduleType: string | null;
  scheduleConfig: ScheduleConfig | null;
  workflowId: string | null;
  scheduleId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IntegrationProfileWithWorkflowConfigDTO extends IntegrationProfileResponseDTO {
  workflowConfig: Record<string, unknown> | null;
}

export function mapIntegrationProfileToDTO(profile: IntegrationProfile): IntegrationProfileResponseDTO {
  return {
    id: profile.id.attributes.value,
    tenantId: profile.attributes.tenantId.attributes.value,
    type: profile.attributes.type,
    isActive: profile.attributes.isActive,
    targetEntityType: profile.attributes.targetEntityType ?? null,
    profileName: profile.attributes.profileName ?? null,
    dataSourceType: profile.attributes.dataSourceType ?? null,
    dataSourceConfig: profile.attributes.dataSourceConfig ?? null,
    scheduleType: profile.attributes.scheduleType ?? null,
    scheduleConfig: profile.attributes.scheduleConfig ?? null,
    workflowId: profile.attributes.workflowId ?? null,
    scheduleId: profile.attributes.scheduleId ?? null,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}

/**
 * Maps an IntegrationProfile to a DTO including workflow config.
 * Safely gets workflow config, returning null if not available.
 */
export function mapIntegrationProfileWithWorkflowConfigToDTO(
  profile: IntegrationProfile,
): IntegrationProfileWithWorkflowConfigDTO {
  const baseDTO = mapIntegrationProfileToDTO(profile);

  // Safely get workflow config - returns null if dataSourceType is not set or if config is incomplete
  let workflowConfig: Record<string, unknown> | null = null;
  if (profile.attributes.dataSourceType !== undefined) {
    try {
      workflowConfig = profile.getWorkflowConfig();
    } catch {
      // getWorkflowConfig can throw BadValueError if config is incomplete
      workflowConfig = null;
    }
  }

  return {
    ...baseDTO,
    workflowConfig,
  };
}
