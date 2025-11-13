/**
 * Domain-agnostic message context information
 * This type is framework-independent and represents only the data the domain layer needs.
 * partitionId is optional and may not be available for all message queue types (e.g., Service Bus).
 */
export interface MessageContext {
  partitionId?: string;
}

/**
 * Framework-agnostic handler function type for event processing
 */
export type EventHandler<TInput = unknown[], TOutput = void> = (
  input: TInput,
  context: MessageContext,
) => Promise<TOutput>;
