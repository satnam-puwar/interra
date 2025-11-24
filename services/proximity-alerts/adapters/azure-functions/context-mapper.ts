/**
 * Azure Functions adapter utilities
 * Maps Azure-specific types to domain-agnostic types
 */

import type { InvocationContext } from '@azure/functions';
import type { MessageContext } from '@domain/types';

/**
 * Safely extracts context information from Azure Functions InvocationContext
 * and maps it to the domain-agnostic MessageContext type.
 * Service Bus triggers typically don't provide partitionId, so it will be undefined.
 *
 * @param context - Azure Functions InvocationContext
 * @returns Domain-agnostic MessageContext with partition ID if available
 */
export function mapAzureContextToDomain(context: InvocationContext): MessageContext {
  const isObject = (v: unknown): v is Record<string, unknown> => v != null && typeof v === 'object';

  const hasPartitionId = (v: unknown): v is { partitionId?: unknown } => isObject(v) && 'partitionId' in v;

  const hasBindingPartition = (
    v: unknown,
  ): v is {
    bindingData?: { partitionContext?: { partitionId?: unknown } };
  } =>
    isObject(v) &&
    'bindingData' in v &&
    isObject((v as Record<string, unknown>).bindingData) &&
    'partitionContext' in (v as { bindingData?: Record<string, unknown> }).bindingData! &&
    isObject((v as { bindingData?: { partitionContext?: Record<string, unknown> } }).bindingData!.partitionContext);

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
