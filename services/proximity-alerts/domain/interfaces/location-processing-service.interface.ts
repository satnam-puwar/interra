export interface ILocationProcessorService {
  start(): Promise<void>;
  stop(): Promise<void>;
  processLocationEvents(
    events: Array<{ body?: unknown }>,
    context: { partitionId: string },
  ): Promise<void>;
  healthCheck(): Promise<void>;
}
