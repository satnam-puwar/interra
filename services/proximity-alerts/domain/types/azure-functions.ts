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
  const isObject = (v: unknown): v is Record<string, unknown> => v != null && typeof v === 'object';

  const hasPartitionId = (v: unknown): v is { partitionId?: unknown } =>
    isObject(v) && 'partitionId' in v;

  const hasBindingPartition = (
    v: unknown,
  ): v is {
    bindingData?: { partitionContext?: { partitionId?: unknown } };
  } =>
    isObject(v) &&
    'bindingData' in v &&
    isObject((v as Record<string, unknown>).bindingData) &&
    'partitionContext' in (v as { bindingData?: Record<string, unknown> }).bindingData! &&
    isObject(
      (v as { bindingData?: { partitionContext?: Record<string, unknown> } }).bindingData!
        .partitionContext,
    );

  let partitionId: string | undefined;

  if (hasPartitionId(context) && typeof context.partitionId === 'string') {
    ({ partitionId } = { partitionId: context.partitionId });
  } else if (hasBindingPartition(context)) {
    const { bindingData } = context;
    const { partitionContext } = bindingData!;
    const partitionIdFromContext = partitionContext?.partitionId;
    if (typeof partitionIdFromContext === 'string') {
      partitionId = partitionIdFromContext;
    }
  }

  return partitionId !== undefined && partitionId.length > 0 ? { partitionId } : {};
}
