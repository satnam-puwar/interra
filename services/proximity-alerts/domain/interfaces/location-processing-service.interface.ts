import type { LocationEvent } from '../types/events.js';

export interface ILocationProcessorService {
  start(): Promise<void>;
  stop(): Promise<void>;
  processLocationEvents(
    events: LocationEvent[],
    meta?: { sourcePartitionId?: string },
  ): Promise<void>;
  healthCheck(): Promise<void>;
}
