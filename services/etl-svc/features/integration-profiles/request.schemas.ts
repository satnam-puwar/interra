/**
 * HTTP Request/Response Schemas
 *
 * TypeBox schemas for API request and response validation.
 */

import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';
import { dataSourceTypeSchema } from '@src/domain/schemas/data-source.schemas';
import { scheduleTypeSchema } from '@src/domain/schemas/schedule.schemas';
import {
  databaseConfigSchema,
  webServiceConfigSchema,
  esriConfigSchema,
  fileLocationConfigSchema,
} from '@src/domain/schemas/data-source.schemas';
import { scheduleConfigSchema } from '@src/domain/schemas/schedule.schemas';

// ===== Integration Profile Request Schemas =====

export const createIntegrationProfileRequestSchema = Type.Object({
  profileName: Type.String({ minLength: 1, maxLength: 255 }),
  tenantId: Type.Optional(Type.String({ format: 'uuid' })),
  dataSourceType: dataSourceTypeSchema,
  isActive: Type.Optional(Type.Boolean()),
  // Conditional data source configs (only one should be provided based on dataSourceType)
  dbConfig: Type.Optional(databaseConfigSchema),
  webServiceConfig: Type.Optional(webServiceConfigSchema),
  esriConfig: Type.Optional(esriConfigSchema),
  fileLocationConfig: Type.Optional(fileLocationConfigSchema),
  // Schedule configuration
  scheduleType: Type.Optional(scheduleTypeSchema),
  scheduleConfig: Type.Optional(scheduleConfigSchema),
  // Optional destination for data transformation
  destination: Type.Optional(Type.String()),
});

export type CreateIntegrationProfileRequest = Static<typeof createIntegrationProfileRequestSchema>;

export const updateIntegrationProfileRequestSchema = Type.Object({
  profileName: Type.Optional(Type.String({ minLength: 1, maxLength: 255 })),
  dataSourceType: Type.Optional(dataSourceTypeSchema),
  isActive: Type.Optional(Type.Boolean()),
  dbConfig: Type.Optional(databaseConfigSchema),
  webServiceConfig: Type.Optional(webServiceConfigSchema),
  esriConfig: Type.Optional(esriConfigSchema),
  fileLocationConfig: Type.Optional(fileLocationConfigSchema),
  scheduleType: Type.Optional(scheduleTypeSchema),
  scheduleConfig: Type.Optional(scheduleConfigSchema),
  destination: Type.Optional(Type.String()),
});

export type UpdateIntegrationProfileRequest = Static<typeof updateIntegrationProfileRequestSchema>;

// ===== Test Run Request/Response Schemas =====

export const testRunRequestSchema = Type.Object({
  profileId: Type.Optional(Type.String({ format: 'uuid' })), // For testing existing profile
  // Or inline config for new profile test
  dataSourceType: Type.Optional(dataSourceTypeSchema),
  dbConfig: Type.Optional(databaseConfigSchema),
  webServiceConfig: Type.Optional(webServiceConfigSchema),
  esriConfig: Type.Optional(esriConfigSchema),
  fileLocationConfig: Type.Optional(fileLocationConfigSchema),
  previewRecordCount: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 10 })),
});

export type TestRunRequest = Static<typeof testRunRequestSchema>;

export const testRunResponseSchema = Type.Object({
  success: Type.Boolean(),
  message: Type.String(),
  previewData: Type.Optional(Type.Array(Type.Record(Type.String(), Type.Unknown()))),
  recordCount: Type.Optional(Type.Number()),
  error: Type.Optional(Type.String()),
  executionTime: Type.Number(), // milliseconds
});

export type TestRunResponse = Static<typeof testRunResponseSchema>;
