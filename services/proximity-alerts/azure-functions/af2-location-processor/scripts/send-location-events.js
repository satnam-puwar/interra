// /*
//   Usage:
//     EH_CONN="<conn>" EH_LOCATIONS="<hub>" node services/proximity-alerts/azure-functions/af2-location-processor/scripts/send-location-events.js

//   Optional envs:
//     USER_ID (default: TEST_USER_1)
//     PROXIMITY_KM (default: 2)
// */

// const { EventHubProducerClient } = require('@azure/event-hubs');

// async function main() {
//   const connectionString = process.env.EH_CONN;
//   const eventHubName = process.env.EH_LOCATIONS;
//   if (!connectionString || !eventHubName) {
//     console.error('EH_CONN and EH_LOCATIONS env vars are required');
//     process.exit(1);
//   }

//   const userId = process.env.USER_ID || 'TEST_USER_1';
//   const proximityKm = Number(process.env.PROXIMITY_KM || '2');

//   // Two positions near SF Financial District; ~700m apart to breach 200m guardrail
//   const events = [
//     {
//       body: {
//         userId,
//         lat: 37.7899,
//         lon: -122.4001,
//         proximityKm,
//         timestamp: Date.now(),
//       },
//     },
//     {
//       body: {
//         userId,
//         lat: 37.7928,
//         lon: -122.4075,
//         proximityKm,
//         timestamp: Date.now() + 60_000,
//       },
//     },
//   ];

//   const client = new EventHubProducerClient(connectionString, eventHubName);
//   const batch = await client.createBatch();
//   for (const e of events) {
//     if (!batch.tryAdd(e)) {
//       await client.sendBatch(batch);
//       const newBatch = await client.createBatch();
//       if (!newBatch.tryAdd(e)) {
//         throw new Error('Event too large to add to batch');
//       }
//     }
//   }
//   await client.sendBatch(batch);
//   await client.close();
//   console.log(`Sent ${events.length} events for user ${userId} to ${eventHubName}`);
// }

// main().catch(err => {
//   console.error('Error sending events:', err);
//   process.exit(1);
// });


