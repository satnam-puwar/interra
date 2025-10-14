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
const event_hub_service_ts_1 = require("./event-hub.service.ts");
vitest_1.vi.mock('@azure/event-hubs', () => {
    const defaultCreateBatch = vitest_1.vi.fn(async () => {
        await Promise.resolve();
        return {
            events: [],
            count: 1,
            tryAdd: vitest_1.vi.fn().mockReturnValue(true),
        };
    });
    class EventHubProducerClient {
        connectionString;
        name;
        constructor(connectionString, name) {
            this.connectionString = connectionString;
            this.name = name;
        }
        async createBatch() {
            void this;
            return await defaultCreateBatch();
        }
        async sendBatch() {
            void this;
            await Promise.resolve();
        }
        async getEventHubProperties() {
            void this;
            await Promise.resolve();
            return { name: this.name };
        }
        async close() {
            void this;
            await Promise.resolve();
        }
    }
    return { EventHubProducerClient };
});
(0, vitest_1.describe)('EventHubService', () => {
    const conn = 'Endpoint=sb://test/;SharedAccessKeyName=x;SharedAccessKey=y;EntityPath=z';
    let svc;
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.restoreAllMocks();
        vitest_1.vi.clearAllMocks();
        svc = new event_hub_service_ts_1.EventHubService(conn, 'incidents-eh', 'locations-eh');
    });
    (0, vitest_1.it)('publishes an incident', async () => {
        await (0, vitest_1.expect)(svc.publishIncident({
            tenantId: 't',
            name: 'n',
            lat: 1,
            lon: 2,
            radiusMeters: 100,
        })).resolves.toBeUndefined();
    });
    (0, vitest_1.it)('throws when incident cannot be added to batch', async () => {
        // override createBatch on prototype to simulate failure to add
        const mod = await Promise.resolve().then(() => __importStar(require('@azure/event-hubs')));
        vitest_1.vi.spyOn(mod.EventHubProducerClient.prototype, 'createBatch').mockResolvedValue({
            count: 0,
            tryAdd: vitest_1.vi.fn(() => false),
        });
        const local = new event_hub_service_ts_1.EventHubService(conn);
        await (0, vitest_1.expect)(local.publishIncident({ tenantId: 't', name: 'n', lat: 1, lon: 2, radiusMeters: 1 })).rejects.toThrow(/Failed to add incident event/);
    });
    (0, vitest_1.it)('publishes a location', async () => {
        await (0, vitest_1.expect)(svc.publishLocation({ userId: 'u', lat: 1, lon: 2 })).resolves.toBeUndefined();
    });
    (0, vitest_1.it)('throws when location batch empty', async () => {
        const mod = await Promise.resolve().then(() => __importStar(require('@azure/event-hubs')));
        vitest_1.vi.spyOn(mod.EventHubProducerClient.prototype, 'createBatch').mockResolvedValue({
            count: 0,
            tryAdd: vitest_1.vi.fn(() => false),
        });
        const local = new event_hub_service_ts_1.EventHubService(conn);
        await (0, vitest_1.expect)(local.publishLocation({ userId: 'u', lat: 1, lon: 2 })).rejects.toThrow(/Cannot send empty batch|Failed to add location event/);
    });
    (0, vitest_1.it)('healthCheck calls producers and throws on failure', async () => {
        await (0, vitest_1.expect)(svc.healthCheck()).resolves.toBeUndefined();
        const mod = await Promise.resolve().then(() => __importStar(require('@azure/event-hubs')));
        vitest_1.vi.spyOn(mod.EventHubProducerClient.prototype, 'getEventHubProperties').mockRejectedValue(new Error('down'));
        await (0, vitest_1.expect)(svc.healthCheck()).rejects.toThrow(/Event Hub connectivity failed: down/);
    });
    (0, vitest_1.it)('close closes both producers', async () => {
        const mod = await Promise.resolve().then(() => __importStar(require('@azure/event-hubs')));
        const closeSpy = vitest_1.vi.spyOn(mod.EventHubProducerClient.prototype, 'close');
        await svc.close();
        (0, vitest_1.expect)(closeSpy).toHaveBeenCalledTimes(2);
    });
});
