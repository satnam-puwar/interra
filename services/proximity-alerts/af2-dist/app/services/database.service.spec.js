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
const database_service_ts_1 = require("./database.service.ts");
vitest_1.vi.mock('pg', () => ({
    Pool: vitest_1.vi.fn().mockImplementation(() => ({
        // minimal shape used by PostgresDialect
        // no-ops
        end: vitest_1.vi.fn(),
    })),
}));
vitest_1.vi.mock('kysely', async (orig) => {
    const actual = await orig();
    class KyselyMock {
        static shouldFail = false;
        constructor(param) {
            // mark param used to satisfy lint
            void param;
        }
        selectNoFrom() {
            void this;
            return {
                executeTakeFirst: vitest_1.vi.fn(async () => {
                    await Promise.resolve();
                    if (KyselyMock.shouldFail)
                        throw new Error('fail');
                    return { ok: 1 };
                }),
            };
        }
        async destroy() {
            void this;
            await Promise.resolve();
        }
    }
    class PostgresDialect {
    }
    return { ...actual, Kysely: KyselyMock, PostgresDialect };
});
(0, vitest_1.describe)('DatabaseService', () => {
    let kyselyModule;
    (0, vitest_1.beforeEach)(async () => {
        kyselyModule = await Promise.resolve().then(() => __importStar(require('kysely')));
        // Ensure shouldFail starts as false for each test
        kyselyModule.Kysely.shouldFail = false;
    });
    (0, vitest_1.afterEach)(() => {
        // Always reset shouldFail to false after each test, even if test fails
        kyselyModule.Kysely.shouldFail = false;
    });
    (0, vitest_1.it)('healthCheck returns true on success', async () => {
        const svc = new database_service_ts_1.DatabaseService('postgres://local');
        await (0, vitest_1.expect)(svc.healthCheck()).resolves.toBe(true);
    });
    (0, vitest_1.it)('healthCheck returns false on error', async () => {
        // Set shouldFail to true for this specific test
        kyselyModule.Kysely.shouldFail = true;
        const svc = new database_service_ts_1.DatabaseService('postgres://local');
        await (0, vitest_1.expect)(svc.healthCheck()).resolves.toBe(false);
        // Cleanup is handled by afterEach hook
    });
    (0, vitest_1.it)('close destroys both connections', async () => {
        const destroySpy = vitest_1.vi.spyOn(kyselyModule.Kysely.prototype, 'destroy');
        const svc = new database_service_ts_1.DatabaseService('postgres://local');
        await svc.close();
        (0, vitest_1.expect)(destroySpy).toHaveBeenCalledTimes(2);
    });
});
