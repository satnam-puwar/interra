/**
 * Domain-agnostic event hub context information
 * This type is framework-independent and represents only the data the domain layer needs
 */
export interface EventHubContext {
  partitionId?: string;
}

/**
 * Framework-agnostic handler function type for event processing
 */
export type EventHandler<TInput = unknown[], TOutput = void> = (
  input: TInput,
  context: EventHubContext,
) => Promise<TOutput>;
