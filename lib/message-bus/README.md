# @intterra/message-bus

Lightweight TypeScript helpers for publishing JSON messages to Azure Service Bus topics. It exposes a thin `IMessagePublisher` contract plus an Azure Service Bus implementation with simple retry handling.

## Usage

```typescript
import { AzureServiceBusMessagePublisher } from '@intterra/message-bus';

const publisher = AzureServiceBusMessagePublisher.create({
	connectionString: process.env.SERVICE_BUS_CONNECTION_STRING!,
	topicName: 'events',
	retryConfig: {
		maxRetries: 3,
		retryDelayMs: 500,
		maxRetryDelayMs: 10_000,
	},
});

// Publish a single message
const single = await publisher.publish({ type: 'user.created', userId: '123' });
if (!single.success) {
	console.error('Publish failed', single.error);
}

// Publish a batch
const batch = await publisher.publishBatch([
	{ type: 'user.created', userId: '123' },
	{ type: 'user.updated', userId: '123', name: 'Ada Lovelace' },
]);
batch.forEach(result => {
	if (!result.success) {
		console.error('Batch item failed', result.error, result.message);
	}
});

await publisher.close();
```

### Retry behavior

- Exponential backoff using `retryConfig` (defaults: 3 attempts, 1s base, 30s cap).
- Failures return `{ success: false, error, message }` so callers can log or requeue.
- Batch publish retries the whole batch; failures return one result per input message.

### API

`AzureServiceBusMessagePublisher.create(config)`
- `connectionString`: Azure Service Bus connection string
- `topicName`: topic to publish to
- `retryConfig` (optional): `{ maxRetries, retryDelayMs, maxRetryDelayMs }`

`publish(message)`
- Sends one JSON-serializable object
- Returns `PublishResult<T>` ({ success: true, message } | { success: false, error, message })

`publishBatch(messages)`
- Sends an array of JSON-serializable objects
- Returns `PublishResult<T>[]` in the same order as inputs

`close()`
- Disposes the underlying `ServiceBusClient` and sender

## Development

```bash
pnpm test            # run vitest
pnpm test:watch      # watch mode
pnpm test:coverage   # coverage report
```
