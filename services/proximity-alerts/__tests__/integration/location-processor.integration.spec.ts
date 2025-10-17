import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { StartedTestContainer } from 'testcontainers';
import { GenericContainer, Wait } from 'testcontainers';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import path from 'path';
import fs from 'fs';

let pg: StartedPostgreSqlContainer;
let redis: StartedTestContainer;

const PROXIMITY_SCHEMA = 'proximity';

async function runMigrations(pgUrl: string) {
  const pgMod = await import('pg');
  const client = new pgMod.Client({ connectionString: pgUrl });
  await client.connect();
  await client.query(`CREATE SCHEMA IF NOT EXISTS ${PROXIMITY_SCHEMA}`);
  const migrationsDir = path.resolve(__dirname, '../../infrastructure/database/migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql'))
    .sort();
  for (const f of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, f), 'utf8');
    await client.query(sql);
  }
  await client.end();
}

describe('Integration: Location Processor DI container', () => {
  beforeAll(async () => {
    // Use PostGIS image so migrations that run CREATE EXTENSION postgis succeed
    pg = await new PostgreSqlContainer('postgis/postgis:15-3.5-alpine')
      .withDatabase('proximity')
      .withUsername('local')
      .withPassword('local')
      .withStartupTimeout(60_000)
      .start();

    redis = await new GenericContainer('redis:7-alpine')
      .withExposedPorts(6379)
      .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
      .start();

    const pgUrl = pg.getConnectionUri();
    await runMigrations(pgUrl);

    // Required by di.ts
    process.env.PG_CONNECTION_STRING = pgUrl;
    process.env.REDIS_URL = `redis://${redis.getHost()}:${redis.getMappedPort(6379)}`;
    process.env.COSMOS_ENDPOINT = 'https://dummy.documents.azure.com:443/';
    process.env.COSMOS_KEY = 'dummy-key';
    process.env.COSMOS_DB = 'prox';
    // Disable Cosmos auto-provision to avoid network/auth during tests
    process.env.COSMOS_AUTO_PROVISION = 'false';
    process.env.SKIP_COSMOS_VERIFY = 'true';
    // Event Hub related (dummy, we will mock SDK below)
    process.env.EH_CONN = 'Endpoint=sb://dummy/;SharedAccessKeyName=d;SharedAccessKey=d';
    process.env.EH_LOCATIONS = 'locations-eh';
    process.env.EH_INCIDENTS = 'incidents-eh';

    // Mock @azure/event-hubs to avoid network / auth
    vi.mock('@azure/event-hubs', () => {
      return {
        EventHubProducerClient: class {
          constructor(
            public cs: string,
            public hub: string,
          ) {}

          async createBatch() {
            return { tryAdd: () => true, count: 1 };
          }

          async sendBatch() {
            /* noop */
          }

          async getEventHubProperties() {
            return { name: this.hub };
          }

          async close() {
            /* noop */
          }
        },
        EventHubConsumerClient: class {
          constructor(
            public group: string,
            public cs: string,
            public hub: string,
          ) {}

          subscribe() {
            return { close: async () => undefined };
          }

          async getEventHubProperties() {
            return { name: this.hub };
          }

          async close() {
            /* noop */
          }
        },
      };
    });
  }, 120_000);

  afterAll(async () => {
    // Attempt to close any open services (redis, db) from the DI container if created
    try {
      if ((global as any).__proximityTestContainer != null) {
        const c = (global as any).__proximityTestContainer;
        await Promise.all([
          c.locationProcessorService?.stop?.().catch(() => undefined),
          c.redisService?.close?.().catch(() => undefined),
          c.eventHubService?.close?.().catch(() => undefined),
          c.databaseService?.close?.().catch(() => undefined),
          c.db?.destroy?.().catch(() => undefined),
        ]);
      }
    } catch {
      // ignore teardown errors
    }
    await Promise.all([pg?.stop(), redis?.stop()]);
  }, 60_000);

  it('processes a synthetic location event end-to-end', async () => {
    const { createProximityAlertsContainer } = await import('../../app/di.ts');
    const container = await createProximityAlertsContainer();
    // expose for teardown
    (global as any).__proximityTestContainer = container;

    // Stub cosmos behaviour to avoid network/authorization during test
    const { cosmosService } = container as any;
    cosmosService.shouldEnqueue = async () => true;
    cosmosService.enqueueNotification = async () => undefined;
    const { locationProcessorService, incidentPerimeterService } = container as any;

    const pgMod = await import('pg');
    const client = new pgMod.Client({
      connectionString: process.env.PG_CONNECTION_STRING as string,
    });
    await client.connect();
    await client.query(
      `INSERT INTO proximity.incidents (incident_id, tenant_id, name, location, radius_meters)
       VALUES ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b1', 'Test Incident', ST_GeogFromText('POINT(-122.4194 37.7749)'), 5000)
       ON CONFLICT (incident_id) DO NOTHING`,
    );
    await client.end();

    const testUserId = '11111111-1111-4111-8111-111111111111';
    const events = [{ body: { userId: testUserId, lat: 37.775, lon: -122.4195 } }];
    await (locationProcessorService as any).processLocationEvents(events, { partitionId: '0' });

    const matches = await incidentPerimeterService.findIncidentsWithinPerimeter(
      37.775,
      -122.4195,
      6000,
    );
    expect(matches.length).toBeGreaterThan(0);
  }, 60_000);
});
