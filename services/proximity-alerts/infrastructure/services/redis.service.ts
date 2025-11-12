import type { IKeyValueService } from '@domain/interfaces';
import { createClient, type RedisClientType } from 'redis';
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

  // Intentionally avoid exposing raw client via the interface; keep internal.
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

  // No geoSearch APIs in the generic contract; only keep geoAdd as used by app code.

  async setField(key: string, field: string, value: string): Promise<number> {
    return await this._client.hSet(key, field, value);
  }

  async getField(key: string, field: string): Promise<string | null> {
    const value = await this._client.hGet(key, field);
    return value ?? null;
  }

  async getAllFields(key: string): Promise<Record<string, string>> {
    return await this._client.hGetAll(key);
  }

  async deleteField(key: string, field: string): Promise<number> {
    return await this._client.hDel(key, field);
  }

  async incrementWithTtl(key: string, ttlSeconds: number): Promise<number> {
    const pipeline = this._client.multi();
    pipeline.incr(key);
    pipeline.expire(key, ttlSeconds);
    const results = await pipeline.exec();
    const incrementResult = results?.[0];
    return typeof incrementResult === 'number' ? incrementResult : 0;
  }

  async expire(key: string, seconds: number): Promise<number | boolean | void> {
    return await this._client.expire(key, seconds);
  }

  async close(): Promise<void> {
    if (this._client.isOpen) {
      await this._client.quit();
    }
  }
}
