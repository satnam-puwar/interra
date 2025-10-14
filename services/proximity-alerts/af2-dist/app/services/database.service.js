"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DatabaseService = void 0;
const kysely_1 = require("kysely");
const pg_1 = require("pg");
class DatabaseService {
    _db;
    _readDb;
    constructor(connectionString, readConnectionString, maxConnectionsWrite = 20, maxConnectionsRead = 10, idleTimeoutMs = 30000, connectionTimeoutMs = 10000) {
        const writePool = new pg_1.Pool({
            connectionString,
            max: maxConnectionsWrite,
            idleTimeoutMillis: idleTimeoutMs,
            connectionTimeoutMillis: connectionTimeoutMs,
        });
        const readPool = new pg_1.Pool({
            connectionString: readConnectionString ?? connectionString,
            max: maxConnectionsRead,
            idleTimeoutMillis: idleTimeoutMs,
            connectionTimeoutMillis: connectionTimeoutMs,
        });
        this._db = new kysely_1.Kysely({
            dialect: new kysely_1.PostgresDialect({ pool: writePool }),
        });
        this._readDb = new kysely_1.Kysely({
            dialect: new kysely_1.PostgresDialect({ pool: readPool }),
        });
    }
    get db() {
        return this._db;
    }
    get readDb() {
        return this._readDb;
    }
    /**
     * Performs a health check on the database connection.
     * Uses a lightweight schema-agnostic query to verify connectivity.
     *
     * @returns Promise<boolean> - true if database is healthy, false otherwise
     * @throws Never throws - all errors are caught and logged
     */
    async healthCheck() {
        try {
            // Lightweight schema-agnostic query to verify connectivity
            await this._db.selectNoFrom(eb => eb.val(1).as('ok')).executeTakeFirst();
            return true;
        }
        catch (error) {
            console.error('Database health check failed:', error);
            return false;
        }
    }
    async close() {
        await this._db.destroy();
        await this._readDb.destroy();
    }
}
exports.DatabaseService = DatabaseService;
