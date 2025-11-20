/**
 * HTTP Request/Response Schemas
 *
 * TypeBox schemas for API request and response validation.
 */

/* eslint-disable @typescript-eslint/naming-convention */

import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';
import { DataSourceTypeSchema } from '@src/domain/schemas/data-source.schemas';
import { ScheduleTypeSchema } from '@src/domain/schemas/schedule.schemas';
import {
  DatabaseConfigSchema,
  WebServiceConfigSchema,
  ESRIConfigSchema,
  FileLocationConfigSchema,
} from '@src/domain/schemas/data-source.schemas';
import { ScheduleConfigSchema } from '@src/domain/schemas/schedule.schemas';

// ===== Integration Profile Request Schemas =====

export const CreateIntegrationProfileRequestSchema = Type.Object({
  profileName: Type.String({ minLength: 1, maxLength: 255 }),
  tenantId: Type.Optional(Type.String({ format: 'uuid' })),
  dataSourceType: DataSourceTypeSchema,
  isActive: Type.Optional(Type.Boolean()),
  // Conditional data source configs (only one should be provided based on dataSourceType)
  dbConfig: Type.Optional(DatabaseConfigSchema),
  webServiceConfig: Type.Optional(WebServiceConfigSchema),
  esriConfig: Type.Optional(ESRIConfigSchema),
  fileLocationConfig: Type.Optional(FileLocationConfigSchema),
  // Schedule configuration
  scheduleType: Type.Optional(ScheduleTypeSchema),
  scheduleConfig: Type.Optional(ScheduleConfigSchema),
  // Optional destination for data transformation
  destination: Type.Optional(Type.String()),
});

export type CreateIntegrationProfileRequest = Static<typeof CreateIntegrationProfileRequestSchema>;

export const UpdateIntegrationProfileRequestSchema = Type.Object({
  profileName: Type.Optional(Type.String({ minLength: 1, maxLength: 255 })),
  dataSourceType: Type.Optional(DataSourceTypeSchema),
  isActive: Type.Optional(Type.Boolean()),
  dbConfig: Type.Optional(DatabaseConfigSchema),
  webServiceConfig: Type.Optional(WebServiceConfigSchema),
  esriConfig: Type.Optional(ESRIConfigSchema),
  fileLocationConfig: Type.Optional(FileLocationConfigSchema),
  scheduleType: Type.Optional(ScheduleTypeSchema),
  scheduleConfig: Type.Optional(ScheduleConfigSchema),
  destination: Type.Optional(Type.String()),
});

export type UpdateIntegrationProfileRequest = Static<typeof UpdateIntegrationProfileRequestSchema>;

// ===== Test Run Request/Response Schemas =====

export const TestRunRequestSchema = Type.Object({
  profileId: Type.Optional(Type.String({ format: 'uuid' })), // For testing existing profile
  // Or inline config for new profile test
  dataSourceType: Type.Optional(DataSourceTypeSchema),
  dbConfig: Type.Optional(DatabaseConfigSchema),
  webServiceConfig: Type.Optional(WebServiceConfigSchema),
  esriConfig: Type.Optional(ESRIConfigSchema),
  fileLocationConfig: Type.Optional(FileLocationConfigSchema),
  previewRecordCount: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 10 })),
});

export type TestRunRequest = Static<typeof TestRunRequestSchema>;

export const TestRunResponseSchema = Type.Object({
  success: Type.Boolean(),
  message: Type.String(),
  previewData: Type.Optional(Type.Array(Type.Record(Type.String(), Type.Unknown()))),
  recordCount: Type.Optional(Type.Number()),
  error: Type.Optional(Type.String()),
  executionTime: Type.Number(), // milliseconds
});

export type TestRunResponse = Static<typeof TestRunResponseSchema>;
