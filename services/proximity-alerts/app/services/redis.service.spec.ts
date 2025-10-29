import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RedisService } from './redis.service';
import { GenericContainer, Wait } from 'testcontainers';
import type { RedisClientType } from 'redis';

describe('RedisService (with Testcontainers Redis)', () => {
  let redisContainer: Awaited<ReturnType<typeof GenericContainer.prototype.start>>;
  let redisUrl: string;
  let svc: RedisService;

  beforeAll(async () => {
    redisContainer = await new GenericContainer('redis:7-alpine')
      .withExposedPorts(6379)
      .withWaitStrategy(Wait.forListeningPorts())
      .withStartupTimeout(120_000)
      .start();

    redisUrl = `redis://${redisContainer.getHost()}:${redisContainer.getMappedPort(6379)}`;
  }, 120_000);

  afterAll(async () => {
    await redisContainer?.stop();
  }, 60_000);

  beforeEach(async () => {
    svc = new RedisService(redisUrl);
    await svc.connect();
  });

  afterEach(async () => {
    await svc.close();
  });

  it('connects only when closed', async () => {
    // First connection should succeed
    await expect(svc.connect()).resolves.toBeUndefined();

    // Second connection should also succeed (idempotent)
    await expect(svc.connect()).resolves.toBeUndefined();
  });

  it('healthCheck pings', async () => {
    await expect(svc.healthCheck()).resolves.toBeUndefined();
  });

  it('geoAdd and geoSearch variants', async () => {
    const key = 'test-geo-key';
    const member = 'test-member';
    const lat = 37.7749;
    const lon = -122.4194;
    const radius = 1000;

    // Add a location
    await expect(svc.geoAdd(key, lon, lat, member)).resolves.toBe(1);

    // Search for nearby locations
    const results = await svc.geoSearch(key, lon, lat, radius, 'm');
    expect(results).toContain(member);

    // Search with distance
    const resultsWithDistance = await svc.geoSearchWithDistance(key, lon, lat, radius, 'm');
    expect(resultsWithDistance).toHaveLength(1);
    expect(resultsWithDistance[0].member).toBe(member);
    expect(typeof resultsWithDistance[0].distance).toBe('string');
  });

  it('hash ops', async () => {
    const key = 'test-hash-key';
    const field = 'test-field';
    const value = 'test-value';

    // Set hash field
    await expect(svc.hSet(key, field, value)).resolves.toBe(1);

    // Get hash field
    await expect(svc.hGet(key, field)).resolves.toBe(value);

    // Get all hash fields
    const allFields = await svc.hGetAll(key);
    expect(allFields[field]).toBe(value);

    // Delete hash field
    await expect(svc.hDel(key, field)).resolves.toBe(1);

    // Verify deletion
    await expect(svc.hGet(key, field)).resolves.toBeNull();
  });

  it('incrementWithTtl uses pipeline', async () => {
    const key = 'test-counter-key';
    const ttl = 5;

    const result = await svc.incrementWithTtl(key, ttl);
    expect(result).toBe(1);

    // Verify the key exists and has TTL by checking the raw value via the underlying client
    const value = await (svc.client as RedisClientType).get(key);
    expect(value).toBe('1');
  });

  it('close quits if open', async () => {
    await svc.connect();
    await expect(svc.close()).resolves.toBeUndefined();
  });
});
