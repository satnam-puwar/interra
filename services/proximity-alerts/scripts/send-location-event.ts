import 'dotenv/config';
import { EventHubService } from '../app/services/event-hub.service.ts';

async function main() {
  const conn = process.env.EH_CONN;
  if (!conn) {
    console.error('EH_CONN is required');
    process.exit(1);
  }

  const locationsName = process.env.EH_LOCATIONS || 'locations-eh';
  const incidentsName = process.env.EH_INCIDENTS || 'incidents-eh';

  const svc = new EventHubService(conn, incidentsName, locationsName);

  // Simple test payload
  const userId = process.env.TEST_USER_ID || '00000000-0000-0000-0000-000000000001';
  const lat = Number(process.env.TEST_LAT ?? 37.7749);
  const lon = Number(process.env.TEST_LON ?? -122.4194);

  console.log(`Sending location for user ${userId} to ${locationsName}...`);
  await svc.publishLocation({ userId, lat, lon });
  await svc.close();
  console.log('Done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
