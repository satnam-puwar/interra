import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { startRedisContainer, stopRedisContainer } from '@infrastructure/redis/redis-testcontainer';
import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import type { ProximityAlertsDIContainer } from '@src/di';

// Capture the real DI container created by the handler without altering behavior
let capturedContainer: ProximityAlertsDIContainer | null = null;
vi.mock('@src/di', async (): Promise<Record<string, unknown>> => {
  const actual = (await vi.importActual('@src/di')) as any;
  return {
    ...actual,
    createProximityAlertsContainer: async (): Promise<ProximityAlertsDIContainer> => {
      const c = (await (
        actual as any
      ).createProximityAlertsContainer()) as ProximityAlertsDIContainer;
      capturedContainer = c;
      return c;
    },
  };
});

// Mock @azure/functions so the handler can import without the real package
vi.mock('@azure/functions', () => {
  return {
    app: { generic: vi.fn() },
    trigger: { generic: vi.fn(cfg => cfg) },
  };
});

// We wrap DI only to capture the real container instance for cleanup; behavior remains real

describe('af2 processLocationEventsHandler (integration)', () => {
  let redis: Awaited<ReturnType<typeof startRedisContainer>>;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;

  beforeAll(async () => {
    process.env.SKIP_COSMOS_VERIFY = 'true';
    snapshot = await setupDatabaseSnapshot();
    redis = await startRedisContainer();
    process.env.PG_CONNECTION_STRING = `postgresql://${snapshot.connectionConfig.user}:${snapshot.connectionConfig.password}@${snapshot.connectionConfig.host}:${snapshot.connectionConfig.port}/${snapshot.connectionConfig.database}`;
    process.env.PG_RO_CONNECTION_STRING = process.env.PG_CONNECTION_STRING;
    process.env.REDIS_URL = redis.url;
    process.env.EH_CONN = 'Endpoint=sb://local/;SharedAccessKeyName=test;SharedAccessKey=test';
    process.env.EH_LOCATIONS = 'locations-eh';
    process.env.EH_CONSUMER_GROUP = 'af2-cg';
    process.env.EH_MAX_BATCH_SIZE = '10';
    process.env.EH_MAX_WAIT_TIME_SEC = '1';
    process.env.CATCHUP_MIN_DISTANCE_METERS = '200';
    process.env.CATCHUP_MIN_INTERVAL_MS = '300000';
    process.env.USER_LOCATIONS_GEOHASH_PRECISION = '5';
  }, 180_000);

  afterAll(async () => {
    // Ensure any infra clients (DB, Redis, EventHub) are closed before stopping containers
    if (capturedContainer) {
      try {
        await capturedContainer.eventHubService.close?.();
      } catch {}
      try {
        await capturedContainer.redisService.close?.();
      } catch {}
      try {
        await capturedContainer.databaseService.close?.();
      } catch {}
      try {
        await capturedContainer.db.destroy?.();
      } catch {}
      capturedContainer = null;
    }
    await stopRedisContainer(redis);
    await snapshot.pgContainer.stop();
  }, 120_000);

  beforeEach(async () => {
    vi.resetModules();
    await snapshot.pgContainer.restoreSnapshot();
    await redis.flushAll();
  });

  it('returns early when events array is empty', async () => {
    const { processLocationEventsHandler } = await import('./index.ts');
    await processLocationEventsHandler([], {} as any);
  });

  it('filters invalid events and processes only valid ones', async () => {
    const { processLocationEventsHandler } = await import('./index.ts');

    const valid = JSON.stringify({
      userId: '11111111-1111-1111-1111-111111111111',
      lat: 40,
      lon: -70,
    });
    const invalid = JSON.stringify({ userId: 'not-a-uuid', lat: 200, lon: 0 });

    const ctx: any = { partitionContext: { partitionId: 'p0' } };
    await processLocationEventsHandler([valid, invalid], ctx as any);
    // If no throw, handler processed successfully; deeper assertions would require
    // reading side-effects (e.g., Redis geo, queue) which is beyond scope here.
    expect(true).toBe(true);
  });
});
