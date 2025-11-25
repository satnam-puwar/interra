/**
 * Transform Activity Interface
 * 
 * Implemented by: etl-svc
 * Task Queue: etl-task-queue
 * 
 * Transforms raw data into the target service's expected format
 * 
 * TODO: Define specific input/output fields when implementing actual transformation
 */

export const TRANSFORM_ACTIVITY = 'etl.transform';

export interface TransformInput {
  data: unknown[];
  targetService: string;
  targetType: string;
  [key: string]: unknown;
}

export interface TransformOutput {
  data: unknown[];
  metadata?: Record<string, unknown>;
}

