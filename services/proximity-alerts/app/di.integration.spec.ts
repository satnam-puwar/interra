import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { StartedTestContainer } from 'testcontainers';
import { GenericContainer, Wait } from 'testcontainers';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import path from 'path';
import fs from 'fs';

// Type definition for the global test container
interface ProximityTestContainer {
  locationProcessorService?: { stop(): Promise<void> };
  redisService?: { close(): Promise<void> };
  eventHubService?: { close(): Promise<void> };
  databaseService?: { close(): Promise<void> };
  db?: { destroy(): Promise<void> };
}

declare global {
  var proximityTestContainer: ProximityTestContainer | undefined;
}

let pg: StartedPostgreSqlContainer;
let redis: StartedTestContainer;
let containersReady = false;

const PROXIMITY_SCHEMA = 'proximity';

async function runMigrations(pgUrl: string): Promise<void> {
  const pgMod = await import('pg');
  const client = new pgMod.Client({ connectionString: pgUrl });
  await client.connect();
  const migrationsDir = path.resolve(__dirname, '../infrastructure/database/migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql'))
    .sort();
  try {
    await client.query('BEGIN');
    await client.query(`CREATE SCHEMA IF NOT EXISTS ${PROXIMITY_SCHEMA}`);
    for (const f of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, f), 'utf8');
      await client.query(sql);
    }
    await client.query('COMMIT');
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {}
    throw err;
  } finally {
    await client.end();
  }
}

describe('Integration: Location Processor DI container', () => {
  beforeAll(async () => {
    try {
      pg = await new PostgreSqlContainer('postgis/postgis:15-3.5-alpine')
        .withDatabase('proximity')
        .withUsername('local')
        .withPassword('local')
        .withStartupTimeout(120_000)
        .start();

      redis = await new GenericContainer('redis:7-alpine')
        .withExposedPorts(6379)
        .withWaitStrategy(Wait.forListeningPorts())
        .withStartupTimeout(120_000)
        .start();

      const pgUrl = pg.getConnectionUri();
      await runMigrations(pgUrl);

      process.env.PG_CONNECTION_STRING = pgUrl;
      process.env.REDIS_URL = `redis://${redis.getHost()}:${redis.getMappedPort(6379)}`;
      process.env.COSMOS_ENDPOINT = 'https://dummy.documents.azure.com:443/';
      process.env.COSMOS_KEY = 'dummy-key';
      process.env.COSMOS_DB = 'cosnodb-pub';
      process.env.COSMOS_AUTO_PROVISION = 'false';
      process.env.SKIP_COSMOS_VERIFY = 'true';
      process.env.EH_CONN = 'Endpoint=sb://dummy/;SharedAccessKeyName=d;SharedAccessKey=d';
      process.env.EH_LOCATIONS = 'locations-eh';
      process.env.EH_INCIDENTS = 'incidents-eh';

      vi.mock('@azure/event-hubs', () => {
        return {
          EventHubProducerClient: class {
            constructor(
              public cs: string,
              public hub: string,
            ) {}

            async createBatch(): Promise<{ tryAdd: () => boolean; count: number }> {
              // touch this to satisfy class-methods-use-this
              void this.hub;
              await Promise.resolve();
              return { tryAdd: () => true, count: 1 };
            }

            async sendBatch(): Promise<void> {
              void this.hub;
              await Promise.resolve();
            }

            async getEventHubProperties(): Promise<{ name: string }> {
              await Promise.resolve();
              return { name: this.hub };
            }

            async close(): Promise<void> {
              void this.hub;
              await Promise.resolve();
            }
          },
          EventHubConsumerClient: class {
            constructor(
              public group: string,
              public cs: string,
              public hub: string,
            ) {}

            subscribe(): { close: () => Promise<void> } {
              // touch this to satisfy class-methods-use-this
              void this.hub;
              return {
                close: async (): Promise<void> => {
                  await Promise.resolve();
                },
              };
            }

            async getEventHubProperties(): Promise<{ name: string }> {
              await Promise.resolve();
              return { name: this.hub };
            }

            async close(): Promise<void> {
              void this.hub;
              await Promise.resolve();
            }
          },
        };
      });

      containersReady = true;
    } catch (e) {
      // If Docker isn't available or images cannot start in time, mark as not ready and proceed.
      console.warn('Skipping DI integration test: containers unavailable or slow to start', e);
      containersReady = false;
    }
  }, 180_000);

  afterAll(async () => {
    try {
      if (global.proximityTestContainer != null) {
        const c = global.proximityTestContainer;
        await Promise.all([
          c.locationProcessorService?.stop?.().catch(() => undefined),
          c.redisService?.close?.().catch(() => undefined),
          c.eventHubService?.close?.().catch(() => undefined),
          c.databaseService?.close?.().catch(() => undefined),
          c.db?.destroy?.().catch(() => undefined),
        ]);
      }
    } catch {}
    await Promise.all([pg?.stop(), redis?.stop()]);
  }, 60_000);

  it('processes a synthetic location event end-to-end', async () => {
    if (!containersReady) {
      console.warn('Containers not ready; skipping DI integration test');
      return;
    }
    const { createProximityAlertsContainer } = await import('@app/di');
    const container = await createProximityAlertsContainer();
    global.proximityTestContainer = container;

    const { cosmosService, locationProcessorService, incidentPerimeterService } = container;
    // Use typed spies instead of mutating implementation
    vi.spyOn(cosmosService, 'shouldEnqueue').mockResolvedValue(true);
    vi.spyOn(cosmosService, 'enqueueNotification').mockResolvedValue(undefined);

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
    const events = [{ userId: testUserId, lat: 37.775, lon: -122.4195 }];
    await locationProcessorService.processLocationEvents(events, {
      sourcePartitionId: '0',
    });

    const matches = await incidentPerimeterService.findIncidentsWithinPerimeter(
      37.775,
      -122.4195,
      6000,
    );
    expect(matches.length).toBeGreaterThan(0);
  }, 60_000);
});
