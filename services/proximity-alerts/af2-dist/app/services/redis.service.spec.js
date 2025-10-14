"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const redis_service_ts_1 = require("./redis.service.ts");
const mockClient = {
    isOpen: false,
    connect: vitest_1.vi.fn(async function () {
        this.isOpen = true;
        return Promise.resolve();
    }),
    quit: vitest_1.vi.fn(async function () {
        this.isOpen = false;
        return Promise.resolve();
    }),
    on: vitest_1.vi.fn(),
    ping: vitest_1.vi.fn(async () => Promise.resolve('PONG')),
    geoAdd: vitest_1.vi.fn(async () => Promise.resolve(1)),
    geoSearch: vitest_1.vi.fn(async () => Promise.resolve(['a', 'b'])),
    geoSearchWith: vitest_1.vi.fn(async () => Promise.resolve([{ member: 'a', distance: 1 }, { member: 'b' }])),
    hSet: vitest_1.vi.fn(async () => Promise.resolve(1)),
    hGet: vitest_1.vi.fn(async () => Promise.resolve('v')),
    hGetAll: vitest_1.vi.fn(async () => Promise.resolve({ a: '1' })),
    hDel: vitest_1.vi.fn(async () => Promise.resolve(1)),
    multi: vitest_1.vi.fn(() => {
        const ops = [];
        return {
            incr: vitest_1.vi.fn(() => ops.push(1)),
            expire: vitest_1.vi.fn(() => ops.push(1)),
            exec: vitest_1.vi.fn(async () => Promise.resolve([1, 1])),
        };
    }),
};
vitest_1.vi.mock('redis', () => ({
    createClient: vitest_1.vi.fn(() => mockClient),
    GeoReplyWith: { DISTANCE: 'DISTANCE' },
}));
(0, vitest_1.describe)('RedisService', () => {
    let svc;
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        mockClient.isOpen = false;
        svc = new redis_service_ts_1.RedisService('redis://localhost:6379');
    });
    (0, vitest_1.it)('connects only when closed', async () => {
        await svc.connect();
        (0, vitest_1.expect)(mockClient.connect).toHaveBeenCalledTimes(1);
        await svc.connect();
        (0, vitest_1.expect)(mockClient.connect).toHaveBeenCalledTimes(1);
    });
    (0, vitest_1.it)('healthCheck pings', async () => {
        await (0, vitest_1.expect)(svc.healthCheck()).resolves.toBeUndefined();
        (0, vitest_1.expect)(mockClient.ping).toHaveBeenCalled();
    });
    (0, vitest_1.it)('geoAdd and geoSearch variants', async () => {
        await (0, vitest_1.expect)(svc.geoAdd('k', 1, 2, 'm')).resolves.toBe(1);
        await (0, vitest_1.expect)(svc.geoSearch('k', 1, 2, 10, 'm')).resolves.toEqual(['a', 'b']);
        await (0, vitest_1.expect)(svc.geoSearchWithDistance('k', 1, 2, 10, 'm')).resolves.toEqual([
            { member: 'a', distance: 1 },
            { member: 'b', distance: NaN }, // filtered out by service
        ].filter(x => !Number.isNaN(x.distance)));
    });
    (0, vitest_1.it)('hash ops', async () => {
        await (0, vitest_1.expect)(svc.hSet('k', 'f', 'v')).resolves.toBe(1);
        await (0, vitest_1.expect)(svc.hGet('k', 'f')).resolves.toBe('v');
        await (0, vitest_1.expect)(svc.hGetAll('k')).resolves.toEqual({ a: '1' });
        await (0, vitest_1.expect)(svc.hDel('k', 'f')).resolves.toBe(1);
    });
    (0, vitest_1.it)('incrementWithTtl uses pipeline', async () => {
        await (0, vitest_1.expect)(svc.incrementWithTtl('k', 5)).resolves.toBe(1);
    });
    (0, vitest_1.it)('close quits if open', async () => {
        await svc.connect();
        await svc.close();
        (0, vitest_1.expect)(mockClient.quit).toHaveBeenCalled();
    });
});
