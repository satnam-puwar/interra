import type { EnvironmentConfig } from '@infrastructure/config/environment';
import type { INotificationPublisher } from '@domain/interfaces/notification-publisher.interface';
import { ServiceBusNotificationPublisher } from '@infrastructure/services/notification-publisher.service-bus';

/**
 * Builds a notification publisher instance based on the environment configuration.
 * Returns undefined if Service Bus is not configured.
 *
 * @param env - Environment configuration
 * @returns Notification publisher instance or undefined if not configured
 */
export async function buildNotificationPublisher(env: EnvironmentConfig): Promise<INotificationPublisher | undefined> {
  // If Service Bus connection string is not provided, return undefined
  const connectionString = env.notificationServiceBusConnectionString;
  if (connectionString == null || connectionString.trim() === '') {
    return undefined;
  }

  // Dynamically import Azure Service Bus SDK
  const { ServiceBusClient: serviceBusClient } = await import('@azure/service-bus');

  // Create Service Bus client and sender
  const client = new serviceBusClient(connectionString);
  const topicName = env.notificationServiceBusTopicName ?? 'notification';
  const sender = client.createSender(topicName);

  // Create Service Bus publisher with default retry configuration
  return new ServiceBusNotificationPublisher(client, sender, {
    maxRetries: 3,
    retryDelayMs: 1000,
    maxRetryDelayMs: 30000,
  });
}
