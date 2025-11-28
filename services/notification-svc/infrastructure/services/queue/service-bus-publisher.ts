export class ServiceBusPublisher {
  constructor(private readonly connectionString: string) {}

  async publishToDispatcherQueue(payload: unknown): Promise<void> {
    // TODO: Implement in Task 3.5
    void this.connectionString;
    void payload;
    await Promise.resolve();
    throw new Error('Not implemented yet');
  }
}
