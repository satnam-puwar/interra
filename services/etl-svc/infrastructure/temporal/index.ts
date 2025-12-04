/**
 * Temporal Infrastructure Exports
 *
 * This module provides all Temporal-related infrastructure including:
 * - Client service for interacting with Temporal server
 * - Workflows for ETL orchestration
 * - Activities for data fetching and transformation
 * - Mock store for testing workflow orchestration
 */

export * from './temporal-client.service';

// Workflow exports
export {
  // Workflows
  integrationRunWorkflow,
  transformBatchWorkflow,

  // Types
  type IntegrationConfig,
  type MockRawRow,
  type MockTransformedRow,
  type IntegrationRunWorkflowInput,
  type IntegrationRunWorkflowOutput,
  type TransformBatchWorkflowInput,
  type TransformBatchWorkflowOutput,
  type FetchActivityInput,
  type FetchActivityOutput,
  type LoadBatchActivityInput,
  type LoadBatchActivityOutput,
  type TransformBatchActivityInput,
  type TransformBatchActivityOutput,
  type InsertTransformedBatchActivityInput,
  type InsertTransformedBatchActivityOutput,
  type MarkBatchDoneActivityInput,
  type CompleteRunActivityInput,
  type CompleteRunActivityOutput,
  type BatchMetadata,
  type DatasetMetadata,

  // Activities bundle
  activities,

  // Mock store utilities (for testing)
  writeRawAndCount,
  readRawBatch,
  getRawRowCount,
  writeTransformedBatch,
  getTransformedRows,
  getTransformedRowCount,
  clearAllStores,
  clearDataset,
  getStoreSummary,
} from './workflows';

// Worker utilities
export { createWorker, runWorker, type WorkerConfig } from './workflows/worker';

// Runner utilities
export { createMockConfig, startWorkflow, waitForWorkflow } from './workflows/run';
