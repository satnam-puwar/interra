export interface CacheService {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, options?: { EX?: number }): Promise<void>;
  del(key: string): Promise<void>;
  getdel(key: string): Promise<string | null>;
  disconnect(): Promise<void>;
}
