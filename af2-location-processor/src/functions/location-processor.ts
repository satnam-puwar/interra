import type { InvocationContext } from '@azure/functions';
import { app } from '@azure/functions';
import { sql, SqlBool } from 'kysely';
import { validateLocationEvent } from '../domain/events/validators.js';
import { calculateRegionId } from '../domain/geospatial/geohash.js';
import { generateJobId, calculateShardId } from '../domain/jobs/utils.js';
import { calculateDistance } from '../domain/geospatial/distance.js';
import { RedisService } from '../services/redis.service.js';
import { CosmosService } from '../services/cosmos.service.js';
import { DatabaseService } from '../services/database.service.js';
import type { LocationEvent } from '../types/index.js';
import type { NotificationJob } from '../types/jobs.js';

// Initialize services (singleton pattern for Azure Functions)
let redisService: RedisService;
let cosmosService: CosmosService;
let databaseService: DatabaseService;

function getServices(): {
  redisService: RedisService;
  cosmosService: CosmosService;
  databaseService: DatabaseService;
} {
  redisService ??= new RedisService();
  cosmosService ??= new CosmosService();
  databaseService ??= new DatabaseService();

  return { redisService, cosmosService, databaseService };
}

app.eventHub('location-processor', {
  eventHubName: process.env.EH_LOCATIONS ?? 'locations-eh',
  connection: 'EH_CONN',
  consumerGroup: process.env.EH_CONSUMER_GROUP || 'af2-cg',
  cardinality: 'many',
  handler: async (messages: unknown, context: InvocationContext) => {
    const { redisService, cosmosService, databaseService } = getServices();
    const events = Array.isArray(messages) ? messages : [messages];

    context.log(`Processing ${events.length} location events`);
  },
});
