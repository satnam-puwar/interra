/**
 * @intterra/temporal-contracts
 * 
 * Shared TypeScript interfaces for Temporal activities across services.
 * 
 * This library contains ONLY type definitions and constants.
 * Actual activity implementations live in their respective services.
 * 
 * @example
 * ```typescript
 * // In etl-svc: Implement the activity
 * import type { ExtractInput, ExtractOutput } from '@intterra/temporal-contracts/etl';
 * 
 * export async function extract(input: ExtractInput): Promise<ExtractOutput> {
 *   // Implementation
 * }
 * 
 * // In a workflow: Use the activity from another service
 * import type { LoadCallsForServiceInput, LoadCallsForServiceOutput } from '@intterra/temporal-contracts/cad';
 * import { TASK_QUEUES } from '@intterra/temporal-contracts';
 * 
 * const cadActivities = proxyActivities<{
 *   loadCallsForService(input: LoadCallsForServiceInput): Promise<LoadCallsForServiceOutput>;
 * }>({
 *   taskQueue: TASK_QUEUES.cad,
 * });
 * ```
 */

// Export all service contracts
export * from './src/etl';
export * from './src/cad';

// Export registry and constants
export * from './src/registry';

