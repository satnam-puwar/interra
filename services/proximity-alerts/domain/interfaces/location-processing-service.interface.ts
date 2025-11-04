import type { LocationEvent } from '../types/events.js';

/**
 * Core interface for processing a specific event shape.
 * Prefer this generic for reusability across different event types.
 */
export interface IProcessorCoreService<TEvent> {
  processEvents(events: TEvent[], meta?: { sourcePartitionId?: string }): Promise<void>;
}

/**
 * Full interface including consumer lifecycle management for a specific event shape.
 * Prefer this generic for reusability across different event types.
 */
export interface IProcessorService<TEvent> extends IProcessorCoreService<TEvent> {
  start(): Promise<void>;
  stop(): Promise<void>;
  healthCheck(): Promise<void>;
}

// Convenience aliases for location-specific processors using the generic contracts
export type LocationProcessorCoreService = IProcessorCoreService<LocationEvent>;
export type LocationProcessorService = IProcessorService<LocationEvent>;
