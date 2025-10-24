#!/usr/bin/env tsx
/**
 * Helper script to publish test location events to the configured Event Hub.
 *
 * Usage examples:
 *  pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts \
 *    --user u123 --lat 37.7749 --lon -122.4194
 *
 *  pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts \
 *    --file ./events.json
 *
 * Environment variables required:
 *   EH_CONN            - Event Hub namespace connection string (listen/send)
 *   EH_LOCATIONS       - Location Event Hub name
 * Optional:
 *   LOG_LEVEL=debug
 */
import { EventHubProducerClient, type EventDataBatch } from '@azure/event-hubs';
import fs from 'fs';
import path from 'path';

interface CLIOptions { user?: string; lat?: number; lon?: number; file?: string; batchSize?: number; proximityKm?: number; timestamp?: number }

type LocationEvent = {
  userId: string;
  lat: number;
  lon: number;
  proximityKm?: number;
  timestamp?: number;
};

function parseArgs(): CLIOptions {
  const out: CLIOptions = {};
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--user') out.user = args[++i];
    else if (a === '--lat') out.lat = Number(args[++i]);
    else if (a === '--lon') out.lon = Number(args[++i]);
  else if (a === '--file') out.file = args[++i];
  else if (a === '--proximityKm') out.proximityKm = Number(args[++i]);
  else if (a === '--timestamp') out.timestamp = Number(args[++i]);
    else if (a === '--batch-size') out.batchSize = Number(args[++i]);
  }
  return out;
}

function coerceEventShape(e: unknown): LocationEvent {
  if (e == null || typeof e !== 'object') throw new Error('Event must be an object');
  const obj = e as Record<string, unknown>;

  const userId = obj.userId;
  const lat = obj.lat;
  const lon = obj.lon;
  const proximityKm = obj.proximityKm;
  const timestampRaw = obj.timestamp;
  const legacyTs = (obj as { ts?: unknown }).ts;

  if (typeof userId !== 'string') throw new Error('Event missing string userId');
  if (typeof lat !== 'number') throw new Error('Event missing numeric lat');
  if (typeof lon !== 'number') throw new Error('Event missing numeric lon');
  if (proximityKm != null && typeof proximityKm !== 'number') throw new Error('proximityKm must be number');

  let timestamp: number | undefined;
  if (timestampRaw == null && typeof legacyTs === 'number') {
    timestamp = legacyTs;
  } else if (timestampRaw != null) {
    if (typeof timestampRaw !== 'number') throw new Error('timestamp must be number');
    timestamp = timestampRaw;
  }

  return { userId, lat, lon, proximityKm: proximityKm as number | undefined, timestamp };
}

function loadEvents(opts: CLIOptions) {
  if (opts.file) {
    const p = path.resolve(process.cwd(), opts.file);
    const raw = fs.readFileSync(p, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('File must contain a JSON array of events');
    return parsed.map(coerceEventShape);
  }
  if (!opts.user || opts.lat == null || opts.lon == null) {
    throw new Error('Provide --user, --lat, --lon or use --file with an array of events');
  }
  return [
    {
      userId: opts.user,
      lat: opts.lat,
      lon: opts.lon,
      proximityKm: opts.proximityKm,
      timestamp: opts.timestamp ?? Date.now(),
    },
  ];
}

async function main() {
  const opts = parseArgs();
  const connectionString = process.env.EH_CONN;
  const eventHubName = process.env.EH_LOCATIONS;
  if (!connectionString) throw new Error('EH_CONN env var required');
  if (!eventHubName) throw new Error('EH_LOCATIONS env var required');

  const events = loadEvents(opts);
  const producer = new EventHubProducerClient(connectionString, eventHubName);
  try {
    let batch: EventDataBatch = await producer.createBatch();
    for (const e of events) {
      if (!batch.tryAdd({ body: e })) {
        // send current batch and start a new one
        await producer.sendBatch(batch);
        const next = await producer.createBatch();
        if (!next.tryAdd({ body: e })) {
          throw new Error('Event too large to fit in empty batch');
        }
        batch = next;
      }
    }
    if (batch.count > 0) {
      await producer.sendBatch(batch);
    }
    console.log(`Published ${events.length} event(s) to ${eventHubName}`);
  } finally {
    await producer.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
