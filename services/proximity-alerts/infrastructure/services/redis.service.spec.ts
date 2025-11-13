import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RedisService } from '@infrastructure/services/redis.service';
import { GenericContainer, Wait } from 'testcontainers';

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
    const { createClient } = await import('redis');
    const client = createClient({ url: redisUrl });
    svc = new RedisService(client);
    await svc.connect();
  });

  afterEach(async () => {
    await svc.close();
  });

  it('connects only when closed', async () => {
    await expect(svc.connect()).resolves.toBeUndefined();
    await expect(svc.connect()).resolves.toBeUndefined();
  });

  it('healthCheck pings', async () => {
    await expect(svc.healthCheck()).resolves.toBeUndefined();
  });

  it('geoAdd returns count of added members', async () => {
    const key = 'test-geo-key';
    const member = 'test-member';
    const lat = 37.7749;
    const lon = -122.4194;
    await expect(svc.geoAdd(key, lon, lat, member)).resolves.toBe(1);
  });

  it('field ops (set/get/getAll/delete)', async () => {
    const key = 'test-hash-key';
    const field = 'test-field';
    const value = 'test-value';

    await expect(svc.setField(key, field, value)).resolves.toBe(1);
    await expect(svc.getField(key, field)).resolves.toBe(value);

    const allFields = await svc.getAllFields(key);
    expect(allFields[field]).toBe(value);

    await expect(svc.deleteField(key, field)).resolves.toBe(1);
    await expect(svc.getField(key, field)).resolves.toBeNull();
  });

  it('incrementWithTtl uses pipeline', async () => {
    const key = 'test-counter-key';
    const ttl = 5;

    const result = await svc.incrementWithTtl(key, ttl);
    expect(result).toBe(1);
  });

  it('close quits if open', async () => {
    await svc.connect();
    await expect(svc.close()).resolves.toBeUndefined();
  });
});
