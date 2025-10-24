// services/proximity-alerts/scripts/run-location-processor-local.ts
import fs from 'fs';
import path from 'path';
import { sql } from 'kysely';
import { createProximityAlertsContainer } from '../../../../app/di';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Kysely } from 'kysely';
import type { ProximityDatabase } from '../../../../infrastructure/database/database';
import { NotFoundError } from '@intterra/errors';

type Values = Record<string, string>;

async function loadLocalSettings(): Promise<void> {
  const p = path.resolve(
    'services/proximity-alerts/adapters/azure-functions/af2-location-processor/local.settings.json',
  );
  try {
    const raw = fs.readFileSync(p, 'utf8');
    const json = JSON.parse(raw) as { Values?: Values };
    for (const [k, v] of Object.entries(json.Values ?? {})) {
      process.env[k] = v;
    }
  } catch (e) {
    const err = e as NodeJS.ErrnoException | SyntaxError | unknown;
    const reason =
      typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message?: unknown }).message ?? 'unknown error')
        : String(err);
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : undefined;
    const msg =
      code === 'ENOENT'
        ? `Failed to load local.settings.json: file not found at ${p}`
        : `Failed to parse local.settings.json at ${p}: ${reason}`;
    // Log and rethrow so callers fail predictably
    console.error(msg);
    throw new Error(msg);
  }
}

async function maybeSeedSampleData(db: Kysely<ProximityDatabase>) {
  // Seed one 2km incident near SF Financial District
  await sql`
      INSERT INTO proximity.incidents (
        incident_id, tenant_id, name, description, location, radius_meters, status,
        incident_creation_timestamp, created_at, updated_at
      )
      SELECT gen_random_uuid(), gen_random_uuid(), 'Test Incident A', 'Sample incident near SF',
             ST_GeogFromText('POINT(-122.40010 37.78990)'), 2000, 'active',
             NOW() - INTERVAL '3 minutes', NOW(), NOW()
      WHERE NOT EXISTS (
        SELECT 1 FROM proximity.incidents
        WHERE name = 'Test Incident A' AND status = 'active'
      );
    `.execute(db);

  // Seed one LOI for the test user
  await sql`
      INSERT INTO proximity.locations_of_interest (
        loi_id, user_id, name, location, radius_meters, enabled, created_at, updated_at
      )
      SELECT gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 'User LOI A',
             ST_GeogFromText('POINT(-122.40010 37.78990)'), 1000, true,
             NOW() - INTERVAL '10 minutes', NOW()
      WHERE NOT EXISTS (
        SELECT 1 FROM proximity.locations_of_interest
        WHERE name = 'User LOI A' AND user_id = '00000000-0000-4000-8000-000000000001'
      );
    `.execute(db);
}

async function getSeededIds(db: Kysely<ProximityDatabase>): Promise<{ incidentId: string; loiId: string }> {
  const incident = await db
    .selectFrom('proximity.incidents')
    .select(['incidentId'])
    .where('name', '=', 'Test Incident A')
    .orderBy('createdAt', 'desc')
    .executeTakeFirst();

  const loi = await db
    .selectFrom('proximity.locations_of_interest')
    .select(['loiId'])
    .where('name', '=', 'User LOI A')
    .where('userId', '=', '00000000-0000-4000-8000-000000000001')
    .orderBy('createdAt', 'desc')
    .executeTakeFirst();

  if (!incident || !loi) {
    throw new NotFoundError('Seeded incident/LOI not found. Did seeding fail?');  
  }

  return { incidentId: incident.incidentId, loiId: loi.loiId };
}

async function verifyPostgres(db: Kysely<ProximityDatabase>, userId: string) {
  const states = await db
    .selectFrom('proximity.user_perimeter_state')
    .selectAll()
    .where('userId', '=', userId)
    .orderBy('updatedAt', 'desc')
    .limit(5)
    .execute();

  console.log('PostgreSQL user_perimeter_state (latest 5):');
  console.table(
    states.map((s) => ({
      userId: s.userId,
      incidentId: s.incidentId,
      isInside: s.isInside,
      distanceMeters: s.distanceMeters,
      enteredAt: s.enteredAt,
      lastNotifiedAt: s.lastNotifiedAt,
      notificationCount: s.notificationCount,
      updatedAt: s.updatedAt,
    })),
  );
}

type RedisClientLike = {
  keys(pattern: string): Promise<string[]>;
  geopos(key: string, member: string): Promise<unknown>;
};

type RedisServiceLike = {
  hGetAll(key: string): Promise<Record<string, unknown>>;
  client?: RedisClientLike;
};

async function verifyRedis(redisService: RedisServiceLike, userId: string) {
  const catchupKey = `user:catchup:${userId}`;
  const catchup = await redisService.hGetAll(catchupKey);
  console.log('Redis catch-up:', catchup);

  const locationKey = `user:location:${userId}`;
  const loc = await redisService.hGetAll(locationKey);
  console.log('Redis user location:', loc);

  try {
    // This may be disabled in production, fine for local dev
    const keys: string[] = (await redisService.client?.keys('user_locations:*')) ?? [];
    console.log('Redis sharded user_locations keys:', keys);
    if (keys.length > 0) {
      // Optionally read positions for the first key
      const positions = await redisService.client?.geopos(keys[0], userId);
      console.log(`GEOPOS for ${userId} in ${keys[0]}:`, positions);
    }
  } catch {
    console.log('Skipping Redis KEYS/GEOPOS lookup (not permitted in this environment).');
  }
}

type CosmosServiceLike = { jobExists(userId: string, incidentId: string): Promise<boolean> };
type QueueServiceLike = {
  enqueueTransitions(
    items: Array<{ userId: UUID; incidentId: UUID; notificationType: string }>,
  ): Promise<unknown>;
};

async function verifyCosmosDedup(
  cosmosService: CosmosServiceLike,
  queueService: QueueServiceLike,
  userId: string,
  incidentId: string,
) {
  // Simulate duplicate enqueue requests for the same (userId, incidentId)
  const first = await queueService.enqueueTransitions([
    { userId: new UUID(userId), incidentId: new UUID(incidentId), notificationType: 'entry' },
  ]);
  const second = await queueService.enqueueTransitions([
    { userId: new UUID(userId), incidentId: new UUID(incidentId), notificationType: 'entry' },
  ]);

  console.log('Cosmos enqueue results:', { first, second });

  const exists = await cosmosService.jobExists(userId, incidentId);
  console.log('Cosmos jobExists(userId, incidentId):', exists);
}

async function main() {
  await loadLocalSettings();

  // Ensure env knobs are set for the test
  process.env.CATCHUP_MIN_DISTANCE_METERS ||= '200';
  process.env.CATCHUP_MIN_INTERVAL_MS ||= '300000';
  process.env.USER_LOCATIONS_GEOHASH_PRECISION ||= '5';
  process.env.ENABLE_LOI_EVENTS_IN_LOCATION_STREAM ||= 'true';

  const container = await createProximityAlertsContainer();

  // Seed data (safe upserts)
  await maybeSeedSampleData(container.db);
  const { incidentId, loiId } = await getSeededIds(container.db);

  // Optional: ensure RGI is precomputed for the LOI
  // (use LOI center; not strictly required if RGI is built elsewhere)
  try {
    const loiRow = await container.db
      .selectFrom('proximity.locations_of_interest')
      .select(['loiId', 'userId', 'location', 'radiusMeters'])
      .where('loiId', '=', loiId)
      .executeTakeFirst();

    if (loiRow) {
      // Parse WKT "POINT(lon lat)" from the geography (depends on driver)
      const wkt = (loiRow.location as unknown as string) || '';
      const match = /POINT\(([-0-9.]+)\s+([-0-9.]+)\)/.exec(wkt);
      const lon = match ? parseFloat(match[1]) : -122.4001;
      const lat = match ? parseFloat(match[2]) : 37.7899;

      await container.rgiIndexService.computeIncidentsForLoi(
        new UUID(loiId),
        new UUID(loiRow.userId as unknown as string),
        lat,
        lon,
        loiRow.radiusMeters,
      );
      console.log('RGI recomputed for LOI');
    }
  } catch (e) {
    console.warn('RGI recompute skipped:', e);
  }

  // Test user and two locations (>200m apart for catch-up)
  const userId = '00000000-0000-4000-8000-000000000001';
  const locationEvents = [
    {
      body: {
        userId,
        lat: 37.7899,
        lon: -122.4001,
        proximityKm: 2,
        timestamp: Date.now(),
      },
    },
    {
      body: {
        userId,
        lat: 37.7928,
        lon: -122.4075,
        proximityKm: 2,
        timestamp: Date.now() + 60_000,
      },
    },
  ];

  // LOI update event routed on the same stream (since ENABLE_LOI_EVENTS_IN_LOCATION_STREAM=true)
  const loiUpdateEvent = {
    body: {
      loiId,
      userId,
      lat: 37.7899,
      lon: -122.4001,
      radiusMeters: 1000,
      enabled: true,
      eventType: 'upsert',
    },
  };

  // Invoke the AF2 location processor directly
  await container.locationProcessorService.processLocationEvents(
    [...locationEvents, loiUpdateEvent],
    { partitionId: 'local' },
  );

  // Verify PostgreSQL/PostGIS state
  await verifyPostgres(container.db, userId);

  // Verify Redis state and sharded geosets
  await verifyRedis(container.redisService, userId);

  // Verify centralized dedup + queueing in Cosmos by attempting duplicates
  await verifyCosmosDedup(
    container.cosmosService,
    container.notificationQueueService,
    userId,
    incidentId,
  );

  console.log('Local AF2 processor test completed.');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
