import type { IKeyValueService } from '@domain/interfaces';
import { createClient, GeoReplyWith, type RedisClientType } from 'redis';
import pino from 'pino';
import { getEnvironment } from '@infrastructure/config/environment';

const logger = pino({
  level: getEnvironment().logLevel,
  base: { service: 'redis' },
});

export class RedisService implements IKeyValueService {
  private readonly _client: RedisClientType;

  constructor(
    url: string = 'redis://localhost:6379',
    reconnectMultiplier: number = 50,
    reconnectMaxDelayMs: number = 500,
  ) {
    this._client = RedisService.createRedisClient(url, reconnectMultiplier, reconnectMaxDelayMs);
    this.attachEventHandlers();
  }

  private static createRedisClient(
    url: string,
    reconnectMultiplier: number,
    reconnectMaxDelayMs: number,
  ): RedisClientType {
    return createClient({
      url,
      socket: {
        reconnectStrategy: retries => Math.min(retries * reconnectMultiplier, reconnectMaxDelayMs),
      },
    });
  }

  private attachEventHandlers(): void {
    this._client.on('error', err => {
      logger.error({ error: err }, 'Redis Client Error');
    });
    this._client.on('connect', () => {
      logger.info('Redis Client Connected');
    });
  }

  get client(): RedisClientType {
    return this._client;
  }

  async connect(): Promise<void> {
    if (!this._client.isOpen) {
      await this._client.connect();
    }
  }

  async healthCheck(): Promise<void> {
    await this._client.ping();
  }

  async geoAdd(key: string, lon: number, lat: number, member: string): Promise<number> {
    return await this._client.geoAdd(key, { longitude: lon, latitude: lat, member });
  }

  async geoSearch(
    key: string,
    lon: number,
    lat: number,
    radius: number,
    unit: string,
  ): Promise<string[]> {
    return await this._client.geoSearch(
      key,
      { longitude: lon, latitude: lat },
      { radius, unit: unit as 'm' | 'km' | 'mi' | 'ft' },
    );
  }

  async geoSearchWithDistance(
    key: string,
    lon: number,
    lat: number,
    radius: number,
    unit: string,
  ): Promise<Array<{ member: string; distance: number }>> {
    const results = await this._client.geoSearchWith(
      key,
      { longitude: lon, latitude: lat },
      { radius, unit: unit as 'm' | 'km' | 'mi' | 'ft' },
      [GeoReplyWith.DISTANCE],
    );
    return results
      .filter(
        (result): result is { member: string; distance: number } => result.distance !== undefined,
      )
      .map(result => ({ member: result.member, distance: result.distance! }));
  }

  async hSet(key: string, field: string, value: string): Promise<number> {
    return await this._client.hSet(key, field, value);
  }

  async hGet(key: string, field: string): Promise<string | undefined> {
    return await this._client.hGet(key, field);
  }

  async hGetAll(key: string): Promise<Record<string, string>> {
    return await this._client.hGetAll(key);
  }

  async hDel(key: string, field: string): Promise<number> {
    return await this._client.hDel(key, field);
  }

  async incrementWithTtl(key: string, ttlSeconds: number): Promise<number> {
    const pipeline = this._client.multi();
    pipeline.incr(key);
    pipeline.expire(key, ttlSeconds);
    const results = await pipeline.exec();
    return (results?.[0] as number) ?? 0;
  }

  async close(): Promise<void> {
    if (this._client.isOpen) {
      await this._client.quit();
    }
  }
}
