import type { IKeyValueService } from '@domain/interfaces';
import type { createClient } from 'redis';
import pino from 'pino';
import { getEnvironment } from '@infrastructure/config/environment';

const logger = pino({
  level: getEnvironment().logLevel,
  base: { service: 'redis' },
});

export class RedisService implements IKeyValueService {
  constructor(private readonly _client: ReturnType<typeof createClient>) {
    this.attachEventHandlers();
  }

  private attachEventHandlers(): void {
    this._client.on('error', err => {
      logger.error(
        {
          error: err,
          message: err instanceof Error ? err.message : String(err),
        },
        'Redis Client Error',
      );
    });
    this._client.on('connect', () => {
      logger.info('Redis Client Connected');
    });
    this._client.on('ready', () => {
      logger.info('Redis Client Ready');
    });
    this._client.on('reconnecting', () => {
      logger.warn('Redis Client Reconnecting');
    });
  }

  // Intentionally avoid exposing raw client via the interface; keep internal.
  get client(): ReturnType<typeof createClient> {
    return this._client;
  }

  async connect(): Promise<void> {
    if (this._client.isOpen) {
      logger.info('✅ Redis already connected');
      return;
    }

    // Simple connection attempt - the client handles retries internally
    try {
      logger.info('Attempting Redis connection...');
      await this._client.connect();

      // Verify connection with a ping
      await this._client.ping();
      logger.info('✅ Redis connection successful');
    } catch (error) {
      logger.error(
        {
          error,
          message: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        },
        '❌ Redis connection failed',
      );
      throw error;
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
