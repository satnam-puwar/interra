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

/**
 * Create integration profile request schema.
 * Uses flat dataSourceType + dataSourceConfig fields matching the entity structure.
 */
export const createIntegrationProfileRequestSchema = Type.Object({
  type: integrationProfileTypeEnum,
  tenantId: Type.Optional(Type.String({ format: 'uuid' })),
  isActive: Type.Optional(Type.Boolean()),
  targetEntityType: Type.Optional(targetEntityTypeEnum),
  profileName: Type.Optional(Type.String({ minLength: 1, maxLength: 255 })),
  dataSourceType: dataSourceTypeSchema,
  dataSourceConfig: dataSourceConfigSchema,
  scheduleType: Type.Optional(scheduleTypeSchema),
  scheduleConfig: Type.Optional(scheduleConfigSchema),
});

export type CreateIntegrationProfileRequest = Static<typeof createIntegrationProfileRequestSchema>;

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

export type UpdateIntegrationProfileRequest = Static<typeof updateIntegrationProfileRequestSchema>;

export const listIntegrationProfilesQuerySchema = Type.Object({
  page: Type.Optional(Type.Number({ minimum: 1 })),
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 1000 })),
  type: Type.Optional(integrationProfileTypeEnum),
  isActive: Type.Optional(Type.Boolean()),
});

export const createIntegrationProfileResponseSchema = Type.Object({
  profile: integrationProfileSchema,
});

export const updateIntegrationProfileResponseSchema = Type.Object({
  profile: integrationProfileSchema,
});

export const getIntegrationProfileResponseSchema = Type.Object({
  profile: integrationProfileSchema,
});

export const listIntegrationProfilesResponseSchema = Type.Object({
  profiles: Type.Array(integrationProfileSchema),
  total: Type.Number(),
  page: Type.Number(),
  limit: Type.Number(),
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
