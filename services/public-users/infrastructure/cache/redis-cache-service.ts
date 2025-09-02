import type { RedisClientType } from 'redis';
import { createClient } from 'redis';
import type { CacheService } from './cache-service';

export class RedisCacheService implements CacheService {
  private readonly client: RedisClientType;

  constructor(redisUrl?: string) {
    this.client = createClient({
      url: redisUrl ?? process.env['REDIS-URL'] ?? 'redis://localhost:6379',
    });
  }

  async initialize(): Promise<void> {
    this.client.on('error', (err: unknown) => {
      if (err instanceof Error) {
        console.error('Redis Client Error', err.message);
      } else {
        console.error('Unknown Redis Client Error', err);
      }
    });
    if (!this.client.isOpen) {
      await this.client.connect();
    }
  }

  async get(key: string): Promise<string | null> {
    return await this.client.get(key);
  }

  async set(key: string, value: string, options?: { EX?: number }): Promise<void> {
    await this.client.set(key, value, options);
  }

  async del(key: string): Promise<void> {
    await this.client.del(key);
  }

  async disconnect(): Promise<void> {
    await this.client.disconnect();
  }
}
