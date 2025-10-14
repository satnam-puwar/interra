"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisService = void 0;
const redis_1 = require("redis");
class RedisService {
    _client;
    constructor(url = 'redis://localhost:6379', reconnectMultiplier = 50, reconnectMaxDelayMs = 500) {
        this._client = (0, redis_1.createClient)({
            url,
            socket: {
                reconnectStrategy: retries => Math.min(retries * reconnectMultiplier, reconnectMaxDelayMs),
            },
        });
        this._client.on('error', err => {
            console.error('Redis Client Error', err);
        });
        this._client.on('connect', () => {
            console.log('Redis Client Connected');
        });
    }
    get client() {
        return this._client;
    }
    async connect() {
        if (!this._client.isOpen) {
            await this._client.connect();
        }
    }
    async healthCheck() {
        await this._client.ping();
    }
    async geoAdd(key, lon, lat, member) {
        return await this._client.geoAdd(key, { longitude: lon, latitude: lat, member });
    }
    async geoSearch(key, lon, lat, radius, unit) {
        return await this._client.geoSearch(key, { longitude: lon, latitude: lat }, { radius, unit: unit });
    }
    async geoSearchWithDistance(key, lon, lat, radius, unit) {
        const results = await this._client.geoSearchWith(key, { longitude: lon, latitude: lat }, { radius, unit: unit }, [redis_1.GeoReplyWith.DISTANCE]);
        return results
            .filter((result) => result.distance !== undefined)
            .map(result => ({ member: result.member, distance: result.distance }));
    }
    async hSet(key, field, value) {
        return await this._client.hSet(key, field, value);
    }
    async hGet(key, field) {
        return await this._client.hGet(key, field);
    }
    async hGetAll(key) {
        return await this._client.hGetAll(key);
    }
    async hDel(key, field) {
        return await this._client.hDel(key, field);
    }
    async incrementWithTtl(key, ttlSeconds) {
        const pipeline = this._client.multi();
        pipeline.incr(key);
        pipeline.expire(key, ttlSeconds);
        const results = await pipeline.exec();
        return results?.[0] ?? 0;
    }
    async close() {
        if (this._client.isOpen) {
            await this._client.quit();
        }
    }
}
exports.RedisService = RedisService;
