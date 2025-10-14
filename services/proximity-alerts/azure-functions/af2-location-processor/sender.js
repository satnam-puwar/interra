const { EventHubProducerClient } = require('@azure/event-hubs');

(async () => {
  const connectionString = process.env.EH_CONN;
  const eventHubName = process.env.EH_LOCATIONS;

  if (!connectionString || !eventHubName) {
    console.error('Missing EH_CONN or EH_LOCATIONS');
    process.exit(1);
  }

  const producer = new EventHubProducerClient(connectionString, eventHubName);
  const batch = await producer.createBatch();
  batch.tryAdd({ body: { deviceId: 'dev-1', lat: 39.1, lon: -104.8, ts: Date.now() } });
  batch.tryAdd({ body: { deviceId: 'dev-2', lat: 39.2, lon: -104.9, ts: Date.now() } });
  await producer.sendBatch(batch);
  await producer.close();
  console.log('Sent test events');
})();
