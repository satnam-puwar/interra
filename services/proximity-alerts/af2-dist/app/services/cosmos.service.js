"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CosmosService = void 0;
const cosmos_1 = require("@azure/cosmos");
class CosmosService {
    _client;
    _database;
    _jobsContainer;
    _historyContainer;
    constructor(endpoint, key, databaseName = 'prox', requestTimeoutMs = 10000, maxWaitTimeSec = 30) {
        this._client = new cosmos_1.CosmosClient({
            endpoint,
            key,
            connectionPolicy: {
                requestTimeout: requestTimeoutMs,
                retryOptions: {
                    maxRetryAttemptCount: 3,
                    maxWaitTimeInSeconds: maxWaitTimeSec,
                },
            },
        });
        this._database = this._client.database(databaseName);
        this._jobsContainer = this._database.container('notification_jobs');
        this._historyContainer = this._database.container('notification_history');
    }
    async createJob(job) {
        await this._jobsContainer.items.create(job);
    }
    async createJobIdempotent(job) {
        try {
            await this._jobsContainer.items.create(job);
            return job;
        }
        catch (error) {
            const err = error;
            if (err.code === 409) {
                // Job already exists, return existing job
                const existingJob = await this.getJobById(job.id);
                return existingJob;
            }
            throw error;
        }
    }
    async getJobById(id) {
        try {
            const { resource } = await this._jobsContainer.item(id).read();
            return resource;
        }
        catch (error) {
            const err = error;
            if (err.code === 404) {
                return null;
            }
            throw error;
        }
    }
    async getJobsByShard(shardId, status, limit) {
        const query = {
            query: 'SELECT * FROM c WHERE c.shardId = @shardId AND c.status = @status ORDER BY c.createdAt',
            parameters: [
                { name: '@shardId', value: shardId },
                { name: '@status', value: status },
            ],
        };
        const { resources } = await this._jobsContainer.items.query(query).fetchNext();
        return resources.slice(0, limit);
    }
    async updateJobStatus(jobId, status, errorMessage) {
        const job = await this._jobsContainer.item(jobId).read();
        job.resource.status = status;
        job.resource.updatedAt = new Date().toISOString();
        if (errorMessage != null && errorMessage !== '') {
            job.resource.errorMessage = errorMessage;
        }
        await this._jobsContainer.item(jobId).replace(job.resource);
    }
    async createHistory(history) {
        await this._historyContainer.items.create(history);
    }
    async getHistory(userId, incidentId) {
        const query = {
            query: 'SELECT * FROM c WHERE c.userId = @userId AND c.incidentId = @incidentId',
            parameters: [
                { name: '@userId', value: userId },
                { name: '@incidentId', value: incidentId },
            ],
        };
        const { resources } = await this._historyContainer.items.query(query).fetchNext();
        return resources.length > 0 ? resources[0] : null;
    }
    async historyExists(userId, incidentId) {
        const history = await this.getHistory(userId, incidentId);
        return history !== null;
    }
    async jobExists(userId, incidentId) {
        const query = {
            query: "SELECT * FROM c WHERE c.userId = @userId AND c.incidentId = @incidentId AND c.status IN ('PENDING', 'PROCESSING')",
            parameters: [
                { name: '@userId', value: userId },
                { name: '@incidentId', value: incidentId },
            ],
        };
        const { resources } = await this._jobsContainer.items.query(query).fetchNext();
        return resources.length > 0;
    }
    async shouldEnqueue(userId, incidentId) {
        const [historyExists, jobExists] = await Promise.all([
            this.historyExists(userId, incidentId),
            this.jobExists(userId, incidentId),
        ]);
        return !historyExists && !jobExists;
    }
    async enqueueNotification(userId, incidentId, notificationType) {
        const job = {
            id: `${userId}-${incidentId}-${Date.now()}`,
            userId,
            incidentId,
            status: 'PENDING',
            shardId: Math.floor(Math.random() * 10), // Simple sharding
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            metadata: {
                notificationType,
            },
        };
        await this.createJobIdempotent(job);
    }
    async healthCheck() {
        await this._database.read();
    }
}
exports.CosmosService = CosmosService;
