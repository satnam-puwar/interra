import { createClient } from 'redis';

export class RedisService {
  private _client: ReturnType<typeof createClient>;

  constructor() {
    this._client = createClient({
      url: process.env.REDIS_URL ?? 'redis://localhost:6379',
      socket: {
        reconnectStrategy: (retries) => Math.min(retries * 50, 500)
      }
    });

    this._client.on('error', (err) => {
      console.error('Redis Client Error', err);
    });

    this._client.on('connect', () => {
      console.log('Redis Client Connected');
    });
  }

  async connect(): Promise<void> {
    if (!this._client.isOpen) {
      await this._client.connect();
    }
  }

  async healthCheck(): Promise<void> {
    if (!this._client.isOpen) {
      await this._client.connect();
    }
    await this._client.ping();
  }

  async close(): Promise<void> {
    if (this._client.isOpen) {
      await this._client.quit();
    }
  }
}