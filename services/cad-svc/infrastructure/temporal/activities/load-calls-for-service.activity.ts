import * as activity from '@temporalio/activity';
import type { LoadCallsForServiceInput, LoadCallsForServiceOutput } from '@intterra/temporal-contracts/cad';

/**
 * Activity: Load CAD Calls for Service
 *
 * This activity persists CAD call for service data that has been extracted
 * and transformed by the ETL service.
 *
 * Implementation notes:
 * - Should validate incoming call data
 * - Should handle duplicate calls (upsert logic)
 * - Should track which integration profile the data came from
 * - Should maintain audit trail (created_by, created_at, etc.)
 */
export function loadCallsForService(input: LoadCallsForServiceInput): Promise<LoadCallsForServiceOutput> {
  activity.log.info('Loading CAD calls for service', {
    callCount: input.calls.length,
    source: input.source,
    batchId: input.batchId,
  });

  // TODO: Implement actual persistence logic
  // For now, this is a stub implementation
  //
  // Implementation steps:
  // 1. Validate input.calls structure
  // 2. Connect to CAD database
  // 3. For each call:
  //    - Check if call already exists (by external ID)
  //    - Insert or update call record
  //    - Track success/failure
  // 4. Return aggregated results

  try {
    // Stub: Simulate successful loading
    const loaded = input.calls.length;
    const skipped = 0;

    activity.log.info('Successfully loaded CAD calls', {
      loaded,
      skipped,
      batchId: input.batchId,
    });

    return Promise.resolve({
      loaded,
      skipped,
      errors: [],
    });
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    activity.log.error('Failed to load CAD calls', {
      error: errorMsg,
      batchId: input.batchId,
      source: input.source,
      stack: error instanceof Error ? error.stack : undefined,
    });

    return Promise.resolve({
      loaded: 0,
      skipped: 0,
      errors: [errorMsg],
    });
  }
}
