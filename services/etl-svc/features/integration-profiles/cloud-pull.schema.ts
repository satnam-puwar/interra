/**
 * Cloud Pull Integration Profile Schemas
 *
 * Re-exports schemas for cloud pull integration profiles.
 * All actual schema definitions are in domain/schemas for better organization.
 */

// Re-export data source schemas
export {
  dataSourceTypeSchema as dataSourceTypeEnum,
  databaseConfigSchema,
  webServiceConfigSchema,
  esriConfigSchema,
  fileLocationConfigSchema,
  // Response schemas for lenient serialization
  databaseConfigResponseSchema,
  webServiceConfigResponseSchema,
  esriConfigResponseSchema,
  fileLocationConfigResponseSchema,
} from '@src/domain/schemas/data-source.schemas';

// Re-export schedule schemas
export { scheduleTypeSchema as scheduleTypeEnum, scheduleConfigSchema } from '@src/domain/schemas/schedule.schemas';

// Re-export request/response schemas
export {
  createIntegrationProfileRequestSchema as createCloudPullProfileRequestSchema,
  updateIntegrationProfileRequestSchema as updateCloudPullProfileRequestSchema,
  testRunRequestSchema,
  testRunResponseSchema,
} from './request.schemas';
