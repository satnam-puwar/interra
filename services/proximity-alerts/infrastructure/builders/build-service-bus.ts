import type { EnvironmentConfig } from '@infrastructure/config/environment';
import type { INotificationPublisher } from '@domain/interfaces/notification-publisher.interface';
import type { IEventPublisher } from '@domain/interfaces';
import type { LocationEvent } from '@domain/types/events';
import { ServiceBusNotificationPublisher } from '@infrastructure/services/notification-publisher.service-bus';
import { ServiceBusEventPublisher } from '@infrastructure/services/service-bus-event-publisher';

/**
 * Builds a notification publisher instance based on the environment configuration.
 * Returns undefined if Service Bus is not configured.
 *
 * @param env - Environment configuration
 * @returns Notification publisher instance or undefined if not configured
 */
export async function buildNotificationPublisher(env: EnvironmentConfig): Promise<INotificationPublisher | undefined> {
  // Use shared Service Bus connection string
  const connectionString = env.serviceBusConnectionString;
  if (connectionString == null || connectionString.trim() === '') {
    return undefined;
  }

  // Dynamically import Azure Service Bus SDK
  const { ServiceBusClient: serviceBusClient } = await import('@azure/service-bus');

  // Create Service Bus client and sender
  const client = new serviceBusClient(connectionString);
  const sender = client.createSender(env.notificationServiceBusQueueName);

  // Create Service Bus publisher with default retry configuration
  return new ServiceBusNotificationPublisher(client, sender, {
    maxRetries: 3,
    retryDelayMs: 1000,
    maxRetryDelayMs: 30000,
  });
}

/**
 * Builds a location event publisher instance using Service Bus queue.
 *
 * @param env - Environment configuration
 * @returns Location event publisher instance or undefined if not configured
 */
export async function buildLocationPublisher(
  env: EnvironmentConfig,
): Promise<IEventPublisher<LocationEvent> | undefined> {
  // Validate configuration
  const connectionString = env.serviceBusConnectionString;
  const queueName = env.locationsServiceBusQueueName;
  if (connectionString == null || connectionString.trim() === '' || queueName == null || queueName.trim() === '') {
    return undefined;
  }

  // Dynamically import Azure Service Bus SDK only when configured
  const { ServiceBusClient: serviceBusClient } = await import('@azure/service-bus');

  // Create Service Bus client and sender for locations queue
  const client = new serviceBusClient(connectionString);
  const sender = client.createSender(queueName);

  // Create Service Bus publisher
  return new ServiceBusEventPublisher<LocationEvent>(client, sender);
}
