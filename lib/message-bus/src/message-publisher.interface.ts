/**
 * Result of publishing a message. Discriminated by `success` to make error presence explicit.
 */
export type PublishResult<T extends Record<string, unknown>> = PublishSuccessResult<T> | PublishFailureResult<T>;

export interface PublishSuccessResult<T extends Record<string, unknown>> {
  /** Publish was successful */
  success: true;
  /** The message that was published */
  message: T;
}

export interface PublishFailureResult<T extends Record<string, unknown>> {
  /** Publish failed */
  success: false;
  /** Error message describing the failure */
  error: string;
  /** The message that was attempted to publish */
  message: T;
}

/**
 * Interface for message publishers.
 */
export interface IMessagePublisher {
  /**
   * Publish a single event to the message bus
   */
  publish<T extends Record<string, unknown>>(message: T): Promise<PublishResult<T>>;

  /**
   * Publish multiple events in batch
   */
  publishBatch<T extends Record<string, unknown>>(messages: ReadonlyArray<T>): Promise<PublishResult<T>[]>;

  /**
   * Close the publisher and clean up resources
   */
  close(): Promise<void>;
}
