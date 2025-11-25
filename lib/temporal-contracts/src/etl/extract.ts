/**
 * Extract Activity Interface
 * 
 * Implemented by: etl-svc
 * Task Queue: etl-task-queue
 * 
 * Extracts raw data from external sources (APIs, SFTP, databases, etc.)
 * 
 * TODO: Define specific input/output fields when implementing actual extraction
 */

export const EXTRACT_ACTIVITY = 'etl.extract';

export interface ExtractInput {
  sourceId: string;
  dataType: string;
  [key: string]: unknown;
}

export interface ExtractOutput {
  data: unknown[];
  metadata?: Record<string, unknown>;
}

