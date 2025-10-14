"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const location_processor_service_ts_1 = require("./location-processor.service.ts");
const validators = __importStar(require("../../domain/events/validators.ts"));
vitest_1.vi.mock('@azure/event-hubs', () => ({
    EventHubConsumerClient: class {
        group;
        cs;
        name;
        constructor(group, cs, name) {
            this.group = group;
            this.cs = cs;
            this.name = name;
        }
        subscribe = vitest_1.vi.fn(() => ({
            close: vitest_1.vi.fn(async () => {
                await Promise.resolve();
            }),
        }));
        close = vitest_1.vi.fn(async () => {
            await Promise.resolve();
        });
        getEventHubProperties = vitest_1.vi.fn(async () => {
            await Promise.resolve();
            return { name: 'locations-eh' };
        });
    },
}));
(0, vitest_1.describe)('LocationProcessorService', () => {
    const config = {
        connectionString: 'Endpoint=sb://test/;SharedAccessKeyName=x;SharedAccessKey=y;',
        eventHubName: 'locations-eh',
        consumerGroup: '$Default',
        maxBatchSize: 50,
        maxWaitTimeInSeconds: 5,
    };
    const container = {
        redisService: {
            geoAdd: vitest_1.vi.fn(async () => Promise.resolve(1)),
            hSet: vitest_1.vi.fn(async () => Promise.resolve(1)),
            client: { expire: vitest_1.vi.fn(async () => Promise.resolve(1)) },
        },
        cosmosService: { shouldEnqueue: vitest_1.vi.fn(async () => Promise.resolve(true)) },
        incidentPerimeterService: {
            findIncidentsWithinPerimeter: vitest_1.vi.fn(async () => Promise.resolve([{ incidentId: 'i1', distanceMeters: 100 }])),
        },
        reverseGeofenceService: {
            findActiveIncidentsForUser: vitest_1.vi.fn(async () => Promise.resolve([{ loiId: 'l1' }])),
        },
        rgiIndexService: { computeIncidentsForLoi: vitest_1.vi.fn(async () => Promise.resolve()) },
    };
    let svc;
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        svc = new location_processor_service_ts_1.LocationProcessorService(config, container);
    });
    (0, vitest_1.it)('start and stop subscribe/close', async () => {
        await svc.start();
        await svc.stop();
    });
    (0, vitest_1.it)('healthCheck proxies to consumer', async () => {
        await (0, vitest_1.expect)(svc.healthCheck()).resolves.toBeUndefined();
    });
    (0, vitest_1.it)('processes valid events and updates services', async () => {
        // invoke private method via any for unit scope
        const events = [{ body: { userId: 'u1', lat: 1, lon: 2, proximityKm: 1 } }];
        // @ts-ignore accessing private for unit test
        await svc.processLocationEvents(events, { partitionId: '0' });
        (0, vitest_1.expect)(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
        (0, vitest_1.expect)(container.redisService.geoAdd).toHaveBeenCalled();
        (0, vitest_1.expect)(container.rgiIndexService.computeIncidentsForLoi).toHaveBeenCalled();
    });
    (0, vitest_1.it)('returns early when no events in batch', async () => {
        // @ts-ignore accessing private for unit test
        await (0, vitest_1.expect)(svc.processLocationEvents([], { partitionId: '0' })).resolves.toBeUndefined();
    });
    (0, vitest_1.it)('skips invalid events', async () => {
        const spy = vitest_1.vi.spyOn(validators, 'validateLocationEvent').mockReturnValue({
            isValid: false,
            errors: ['bad'],
        });
        // @ts-ignore accessing private for unit test
        await (0, vitest_1.expect)(svc.processLocationEvents([{ body: {} }], { partitionId: '0' })).resolves.toBeUndefined();
        (0, vitest_1.expect)(spy).toHaveBeenCalled();
        spy.mockRestore();
    });
    (0, vitest_1.it)('does not enqueue or write to redis when shouldEnqueue=false', async () => {
        container.cosmosService.shouldEnqueue = vitest_1.vi.fn(async () => Promise.resolve(false));
        // @ts-ignore accessing private for unit test
        await svc.processLocationEvents([{ body: { userId: 'u1', lat: 1, lon: 2, proximityKm: 1 } }], { partitionId: '0' });
        (0, vitest_1.expect)(container.redisService.geoAdd).not.toHaveBeenCalled();
    });
    (0, vitest_1.it)('does not compute RGI when reverse geofence returns empty', async () => {
        container.reverseGeofenceService.findActiveIncidentsForUser = vitest_1.vi.fn(async () => Promise.resolve([]));
        // @ts-ignore accessing private for unit test
        await svc.processLocationEvents([{ body: { userId: 'u1', lat: 1, lon: 2, proximityKm: 1 } }], { partitionId: '0' });
        (0, vitest_1.expect)(container.rgiIndexService.computeIncidentsForLoi).not.toHaveBeenCalled();
    });
    (0, vitest_1.it)('throws when start called twice', async () => {
        await svc.start();
        await (0, vitest_1.expect)(svc.start()).rejects.toThrow('already running');
        await svc.stop();
    });
    (0, vitest_1.it)('healthCheck throws when consumer fails', async () => {
        // @ts-ignore reach into private consumer for test
        svc.consumerClient.getEventHubProperties = vitest_1.vi.fn(async () => Promise.reject(new Error('down')));
        await (0, vitest_1.expect)(svc.healthCheck()).rejects.toThrow('health check failed');
    });
});
