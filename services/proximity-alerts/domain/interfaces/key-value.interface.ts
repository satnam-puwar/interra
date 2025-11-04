export interface IKeyValueService {
  // Lifecycle
  connect(): Promise<void>;
  healthCheck(): Promise<void>;
  close(): Promise<void>;

  // TTL and basic key ops
  expire(key: string, seconds: number): Promise<number | boolean | void>;

  // Map-style field operations (generic cache contract)
  setField(key: string, field: string, value: string): Promise<number>;
  getField(key: string, field: string): Promise<string | undefined>;
  getAllFields(key: string): Promise<Record<string, string>>;
  deleteField(key: string, field: string): Promise<number>;

  // Counter utilities
  incrementWithTtl(key: string, ttlSeconds: number): Promise<number>;

  // Geospatial (only what's used by app code)
  geoAdd(key: string, lon: number, lat: number, member: string): Promise<number>;
}
