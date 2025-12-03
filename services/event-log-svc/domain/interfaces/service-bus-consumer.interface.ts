/**
 * Health check status for Service Bus Consumer
 */
export interface ServiceBusHealthStatus {
  /** Whether the consumer is healthy and ready to process messages */
  healthy: boolean;
  /** Whether the consumer is currently started */
  started: boolean;
  /** Whether the client connection is established */
  connected: boolean;
  /** Whether the receiver is active */
  receiverActive: boolean;
  /** Optional error message if unhealthy */
  error?: string;
  /** Last successful message processing time */
  lastSuccessfulProcessing?: Date;
  /** Number of reconnection attempts since last successful connection */
  reconnectionAttempts?: number;
}

/**
 * Interface for Service Bus Consumer
 * Handles consuming messages from Azure Service Bus topics/subscriptions
 */
export interface IServiceBusConsumer {
  /**
   * Start the Service Bus consumer and begin processing messages.
   * Implements retry logic with exponential backoff.
   * @throws Error if unable to start after max retries
   */
  start(): Promise<void>;

  /**
   * Stop the Service Bus consumer and close all connections.
   */
  stop(): Promise<void>;

  /**
   * Check the health status of the Service Bus consumer.
   * @returns Health status indicating if consumer is operational
   */
  healthCheck(): ServiceBusHealthStatus;

  /**
   * Whether the consumer is currently started and processing messages.
   */
  get started(): boolean;
}
