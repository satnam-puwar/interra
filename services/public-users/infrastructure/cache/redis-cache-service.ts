import type { RedisClientType } from 'redis';
import { createClient } from 'redis';
import type { CacheService } from './cache-service';
import { CacheError } from '@intterra/errors';

export class RedisCacheService implements CacheService {
  private readonly client: RedisClientType;
  private isConnecting = false;
  private connectionPromise: Promise<void> | null = null;

  constructor(redisUrl?: string) {
    this.client = createClient({
      url: redisUrl ?? process.env['REDIS-URL'] ?? 'redis://localhost:6379',
      socket: {
        connectTimeout: 10000,
      },
    });

    // Handle Redis errors properly
    this.client.on('error', (err: Error) => {
      console.error('Redis Cache Service Error:', err.message);
      // Reset connection state on error
      this.isConnecting = false;
      this.connectionPromise = null;
    });

    this.client.on('connect', () => {
      console.log('Redis Cache Service connected successfully');
    });

    this.client.on('reconnecting', () => {
      console.log('Redis Cache Service reconnecting...');
    });

    this.client.on('end', () => {
      console.log('Redis Cache Service connection ended');
      this.connectionPromise = null;
    });
  }

  async initialize(): Promise<void> {
    await this.ensureConnection();
  }

  private async ensureConnection(): Promise<void> {
    if (this.client.isOpen) {
      return;
    }

    if (this.connectionPromise) {
      return this.connectionPromise;
    }

    if (this.isConnecting) {
      // Wait for ongoing connection attempt
      while (this.isConnecting && !this.client.isOpen) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      return;
    }

    this.isConnecting = true;
    this.connectionPromise = this.connectWithRetry();

    try {
      await this.connectionPromise;
    } finally {
      this.isConnecting = false;
    }
  }

  private async connectWithRetry(maxRetries = 3): Promise<void> {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this.client.connect();
        console.log('Redis Cache Service connected on attempt', attempt);
        return;
      } catch (error) {
        console.error(`Redis connection attempt ${attempt} failed:`, error);

        if (attempt === maxRetries) {
          throw new CacheError(`Failed to connect to Redis after ${maxRetries} attempts`);
        }

        // Wait before retrying
        await new Promise(resolve => setTimeout(resolve, attempt * 1000));
      }
    }
  }

  async get(key: string): Promise<string | null> {
    try {
      await this.ensureConnection();
      return await this.client.get(key);
    } catch (error) {
      console.error('Redis GET error:', error);
      throw new CacheError(`Failed to get key ${key} from Redis`);
    }
  }

  async set(key: string, value: string, options?: { EX?: number }): Promise<void> {
    try {
      await this.ensureConnection();
      await this.client.set(key, value, options);
    } catch (error) {
      console.error('Redis SET error:', error);
      throw new CacheError(`Failed to set key ${key} in Redis`);
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.ensureConnection();
      await this.client.del(key);
    } catch (error) {
      console.error('Redis DEL error:', error);
      throw new CacheError(`Failed to delete key ${key} from Redis`);
    }
  }

  async getdel(key: string): Promise<string | null> {
    try {
      await this.ensureConnection();
      
      const value = await this.client.get(key);
      if (value !== null) {
        await this.client.del(key);
      }
      return value;
    } catch (error) {
      console.error('Redis GETDEL error:', error);
      throw new CacheError(`Failed to get and delete key ${key} from Redis`);
    }
  }

  async disconnect(): Promise<void> {
    try {
      if (this.client.isOpen) {
        await this.client.quit();
      }
    } catch (error) {
      console.error('Redis disconnect error:', error);
    }
  }

  // Health check method
  async isHealthy(): Promise<boolean> {
    try {
      await this.ensureConnection();
      await this.client.ping();
      return true;
    } catch (error) {
      console.error('Redis health check failed:', error);
      return false;
    }
  }
}
