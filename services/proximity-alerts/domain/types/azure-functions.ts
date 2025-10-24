/**
 * Type definitions for Azure Functions v4
 * Provides proper typing for Azure Functions handlers and context
 */

import type { InvocationContext } from '@azure/functions';

/**
 * Extended Azure Functions invocation context with proper typing for Event Hub fields
 */
export interface EventHubInvocationContext extends InvocationContext {
  partitionId?: string;
  bindingData?: {
    partitionContext?: {
      partitionId?: string;
    };
  };
}

/**
 * Azure Functions handler function type
 */
export type AzureFunctionHandler<TInput = unknown[], TOutput = void> = (
  input: TInput,
  context: InvocationContext,
) => Promise<TOutput>;

/**
 * Event Hub trigger configuration
 */
export interface EventHubTriggerConfig {
  type: 'eventHubTrigger';
  name: string;
  direction: 'in';
  eventHubName: string;
  connection: string;
  consumerGroup?: string;
  cardinality: 'one' | 'many';
}

/**
 * Generic Azure Functions app configuration
 */
export interface AzureFunctionAppConfig {
  trigger: EventHubTriggerConfig;
  handler: AzureFunctionHandler;
}

/**
 * Safe context access helper for Azure Functions
 * Provides type-safe access to Event Hub specific fields
 */
export function getEventHubContext(context: InvocationContext): {
  partitionId?: string;
} {
  const ctxAny = context as unknown as EventHubInvocationContext;
  return {
    partitionId: ctxAny?.partitionId ?? ctxAny?.bindingData?.partitionContext?.partitionId,
  };
}
