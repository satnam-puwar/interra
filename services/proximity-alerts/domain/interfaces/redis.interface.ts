export interface IRedisClient {
  expire(key: string, seconds: number): Promise<number | boolean | void>;
}

export interface IRedisService {
  readonly client: IRedisClient;
  connect(): Promise<void>;
  healthCheck(): Promise<void>;
  geoAdd(key: string, lon: number, lat: number, member: string): Promise<number>;
  geoSearch(key: string, lon: number, lat: number, radius: number, unit: string): Promise<string[]>;
  geoSearchWithDistance(
    key: string,
    lon: number,
    lat: number,
    radius: number,
    unit: string,
  ): Promise<Array<{ member: string; distance: number }>>;
  hSet(key: string, field: string, value: string): Promise<number>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hDel(key: string, field: string): Promise<number>;
  incrementWithTtl(key: string, ttlSeconds: number): Promise<number>;
  close(): Promise<void>;
}
