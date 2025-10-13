import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RedisService } from './redis.service.ts';

const mockClient = {
  isOpen: false,
  connect: vi.fn(async function (this: any) {
    this.isOpen = true;
    return Promise.resolve();
  }),
  quit: vi.fn(async function (this: any) {
    this.isOpen = false;
    return Promise.resolve();
  }),
  on: vi.fn(),
  ping: vi.fn(async () => Promise.resolve('PONG')),
  geoAdd: vi.fn(async () => Promise.resolve(1)),
  geoSearch: vi.fn(async () => Promise.resolve(['a', 'b'])),
  geoSearchWith: vi.fn(async () =>
    Promise.resolve([{ member: 'a', distance: 1 }, { member: 'b' }]),
  ),
  hSet: vi.fn(async () => Promise.resolve(1)),
  hGet: vi.fn(async () => Promise.resolve('v')),
  hGetAll: vi.fn(async () => Promise.resolve({ a: '1' })),
  hDel: vi.fn(async () => Promise.resolve(1)),
  multi: vi.fn(() => {
    const ops: any[] = [];
    return {
      incr: vi.fn(() => ops.push(1)),
      expire: vi.fn(() => ops.push(1)),
      exec: vi.fn(async () => Promise.resolve([1, 1])),
    };
  }),
};

vi.mock('redis', () => ({
  createClient: vi.fn(() => mockClient),
  GeoReplyWith: { DISTANCE: 'DISTANCE' },
}));

describe('RedisService', () => {
  let svc: RedisService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.isOpen = false;
    svc = new RedisService('redis://localhost:6379');
  });

  it('connects only when closed', async () => {
    await svc.connect();
    expect(mockClient.connect).toHaveBeenCalledTimes(1);
    await svc.connect();
    expect(mockClient.connect).toHaveBeenCalledTimes(1);
  });

  it('healthCheck pings', async () => {
    await expect(svc.healthCheck()).resolves.toBeUndefined();
    expect(mockClient.ping).toHaveBeenCalled();
  });

  it('geoAdd and geoSearch variants', async () => {
    await expect(svc.geoAdd('k', 1, 2, 'm')).resolves.toBe(1);
    await expect(svc.geoSearch('k', 1, 2, 10, 'm')).resolves.toEqual(['a', 'b']);
    await expect(svc.geoSearchWithDistance('k', 1, 2, 10, 'm')).resolves.toEqual(
      [
        { member: 'a', distance: 1 },
        { member: 'b', distance: NaN }, // filtered out by service
      ].filter(x => !Number.isNaN(x.distance)),
    );
  });

  it('hash ops', async () => {
    await expect(svc.hSet('k', 'f', 'v')).resolves.toBe(1);
    await expect(svc.hGet('k', 'f')).resolves.toBe('v');
    await expect(svc.hGetAll('k')).resolves.toEqual({ a: '1' });
    await expect(svc.hDel('k', 'f')).resolves.toBe(1);
  });

  it('incrementWithTtl uses pipeline', async () => {
    await expect(svc.incrementWithTtl('k', 5)).resolves.toBe(1);
  });

  it('close quits if open', async () => {
    await svc.connect();
    await svc.close();
    expect(mockClient.quit).toHaveBeenCalled();
  });
});
