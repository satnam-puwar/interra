/**
 * Load Calls for Service Activity Interface
 * 
 * Implemented by: cad-svc
 * Task Queue: cad-task-queue
 * 
 * Persists CAD call for service data that has been extracted and transformed
 * 
 * TODO: Define specific input/output fields when implementing actual loading
 */

export const LOAD_CALLS_FOR_SERVICE_ACTIVITY = 'cad.loadCallsForService';

export interface LoadCallsForServiceInput {
  calls: unknown[];
  source: string;
  batchId: string;
  [key: string]: unknown;
}

export interface LoadCallsForServiceOutput {
  loaded: number;
  skipped: number;
  errors?: unknown[];
}

