import type { LocationEvent } from '../types/events.js';

/**
 * Core interface for location event processing - pure business logic
 * This is used by Azure Functions triggers and other event-driven adapters
 */
export interface ILocationProcessorCoreService {
  processLocationEvents(
    events: LocationEvent[],
    meta?: { sourcePartitionId?: string },
  ): Promise<void>;
}

/**
 * Full interface including EventHub consumer lifecycle management
 * This is used for standalone service deployments with built-in EventHub polling
 */
export interface ILocationProcessorService extends ILocationProcessorCoreService {
  start(): Promise<void>;
  stop(): Promise<void>;
  healthCheck(): Promise<void>;
}
