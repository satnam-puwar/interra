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

    // for (const event of events) {
    //   try {
    //     // Validate event
    //     const validation = validateLocationEvent(event);
    //     if (!validation.isValid) {
    //       context.warn('Invalid location event', validation.errors);
    //       continue;
    //     }

    //     const location = validation.data!;

    //     // Process location update
    //     await processLocationUpdate(location, { redisService, cosmosService, databaseService }, context);

    //     context.log(`Successfully processed location for user: ${location.userId}`);
    //   } catch (error) {
    //     context.error(`Failed to process location event`, error);
    //     // Continue processing other events
    //   }
    // }
  }
});

// async function processLocationUpdate(
//   location: LocationEvent,
//   services: { redisService: RedisService; cosmosService: CosmosService; databaseService: DatabaseService },
//   context: InvocationContext
// ): Promise<void> {
//   const { redisService, cosmosService, databaseService } = services;

//   try {
//     // 1. Update Redis GEO with new location
//     const geohashPrecision = parseInt(process.env.GEOHASH_PRECISION || '5', 10);
//     if (isNaN(geohashPrecision) || geohashPrecision < 1 || geohashPrecision > 12) {
//       throw new Error(`Invalid GEOHASH_PRECISION: ${process.env.GEOHASH_PRECISION}`);
//     }
//     const regionId = calculateRegionId(location.lat, location.lon, geohashPrecision);
//     const geoKey = `user_locations:${regionId}`;

//     await redisService.geoAdd(geoKey, location.lon, location.lat, location.userId);

//     // 2. Update user state
//     const userStateKey = `user_state:${location.userId}`;
//     await redisService.hSet(userStateKey, 'last_lat', location.lat.toString());
//     await redisService.hSet(userStateKey, 'last_lon', location.lon.toString());
//     await redisService.hSet(userStateKey, 'last_updated', Date.now().toString());

//     // 3. Check if catch-up is needed
//     const shouldCatchUp = await shouldPerformCatchUp(location, redisService);

//     if (shouldCatchUp) {
//       context.log(`Performing catch-up for user ${location.userId}`);
//       await performCatchUp(location, { redisService, cosmosService, databaseService }, context);
//     }

//     // 4. Check for LOI entry
//     await checkLoiEntry(location, { redisService, cosmosService, databaseService }, context);

//   } catch (error) {
//     context.error('Error processing location update', error);
//     throw error;
//   }
// }

// async function shouldPerformCatchUp(
//   location: LocationEvent,
//   redisService: RedisService
// ): Promise<boolean> {
//   const userStateKey = `user_state:${location.userId}`;
//   const userState = await redisService.hGetAll(userStateKey);

//   if (!userState.last_catchup_lat || !userState.last_catchup_lon) {
//     return true; // First time, need catch-up
//   }

//   const lastCatchupLat = parseFloat(userState.last_catchup_lat);
//   const lastCatchupLon = parseFloat(userState.last_catchup_lon);
//   const lastCatchupTime = parseInt(userState.last_catchup_time || '0');

//   // Check distance threshold (default 2km)
//   const distance = calculateDistance(location.lat, location.lon, lastCatchupLat, lastCatchupLon);
//   const defaultProximityKm = parseInt(process.env.DEFAULT_PROXIMITY_KM || '2', 10);
//   if (isNaN(defaultProximityKm) || defaultProximityKm <= 0) {
//     throw new Error(`Invalid DEFAULT_PROXIMITY_KM: ${process.env.DEFAULT_PROXIMITY_KM}`);
//   }
//   const distanceThreshold = (location.proximityKm || defaultProximityKm) * 1000; // Convert to meters

//   if (distance > distanceThreshold) {
//     // Check time threshold (default 5 minutes)
//     const timeThreshold = parseInt(process.env.CATCHUP_MIN_INTERVAL_SEC || '300') * 1000;
//     const timeSinceLastCatchup = Date.now() - lastCatchupTime;

//     if (timeSinceLastCatchup > timeThreshold) {
//       // Check global rate limit
//       const globalKey = `catchup_global:${Math.floor(Date.now() / (parseInt(process.env.CATCHUP_GLOBAL_WINDOW_SEC || '60') * 1000))}`;
//       const currentCount = await redisService.incrementWithTtl(globalKey, parseInt(process.env.CATCHUP_GLOBAL_WINDOW_SEC || '60'));
//       const maxCatchups = parseInt(process.env.CATCHUP_GLOBAL_MAX || '100');

//       if (currentCount <= maxCatchups) {
//         return true;
//       }
//     }
//   }

//   return false;
// }

// async function performCatchUp(
//   location: LocationEvent,
//   services: { redisService: RedisService; cosmosService: CosmosService; databaseService: DatabaseService },
//   context: InvocationContext
// ): Promise<void> {
//   const { redisService, cosmosService, databaseService } = services;

//   try {
//     // Query for active incidents near the user
//     const point = `POINT(${location.lon} ${location.lat})`;
//     const defaultProximityKm = parseInt(process.env.DEFAULT_PROXIMITY_KM || '2', 10);
//     const proximityKm = location.proximityKm || (isNaN(defaultProximityKm) || defaultProximityKm <= 0 ? 2 : defaultProximityKm);
//     const proximityRadius = proximityKm * 1000; // Convert to meters

//     const incidents = await databaseService.readDb
//       .selectFrom('proximity.incidents as i')
//       .select((eb) => [
//         'i.incidentId',
//         'i.tenantId',
//         'i.name',
//         'i.radiusMeters',
//         sql<number>`ST_Distance(i.location, ST_GeogFromText(${point}))`.as('distance')
//       ])
//       .where((eb) =>
//         eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())])
//       )
//       .where(sql<SqlBool>`ST_DWithin(i.location, ST_GeogFromText(${point}), ${proximityRadius})`)
//       .execute();

//     // Create notification jobs for incidents within radius
//     for (const incident of incidents) {
//       if (incident.distance <= incident.radiusMeters) {
//         const shouldEnqueue = await cosmosService.shouldEnqueue(location.userId, incident.incidentId);

//         if (shouldEnqueue) {
//           const job: NotificationJob = {
//             id: generateJobId(),
//             userId: location.userId,
//             incidentId: incident.incidentId,
//             shardId: calculateShardId(location.userId, parseInt(process.env.JOB_SHARDS ?? '16')),
//             status: 'PENDING',
//             createdAt: new Date().toISOString(),
//             updatedAt: new Date().toISOString(),
//             metadata: {
//               distanceMeters: Math.round(incident.distance),
//               matchType: 'catchup'
//             }
//           };

//           await cosmosService.createJobIdempotent(job);
//           context.log(`Created catch-up job for user ${location.userId} and incident ${incident.incidentId}`);
//         }
//       }
//     }

//     // Update catch-up state
//     const userStateKey = `user_state:${location.userId}`;
//     await redisService.hSet(userStateKey, 'last_catchup_lat', location.lat.toString());
//     await redisService.hSet(userStateKey, 'last_catchup_lon', location.lon.toString());
//     await redisService.hSet(userStateKey, 'last_catchup_time', Date.now().toString());

//   } catch (error) {
//     context.error('Error during catch-up', error);
//     throw error;
//   }
// }

// async function checkLoiEntry(
//   location: LocationEvent,
//   services: { redisService: RedisService; cosmosService: CosmosService; databaseService: DatabaseService },
//   context: InvocationContext
// ): Promise<void> {
//   const { redisService, cosmosService, databaseService } = services;

//   try {
//     // Check if user entered any LOI
//     const point = `POINT(${location.lon} ${location.lat})`;

//     const lois = await databaseService.readDb
//       .selectFrom('proximity.locations_of_interest as loi')
//       .select((eb) => [
//         'loi.loiId',
//         'loi.userId',
//         'loi.radiusMeters',
//         sql<number>`ST_Distance(loi.location, ST_GeogFromText(${point}))`.as('distance')
//       ])
//       .where('loi.enabled', '=', true)
//       .where('loi.userId', '=', location.userId)
//       .where(sql<SqlBool>`ST_DWithin(loi.location, ST_GeogFromText(${point}), loi.radiusMeters)`)
//       .execute();

//     // For each LOI the user entered, find active incidents
//     for (const loi of lois) {
//       if (loi.distance <= loi.radiusMeters) {
//         const incidents = await databaseService.readDb
//           .selectFrom('proximity.reverse_geofence_index as rgi')
//           .innerJoin('proximity.incidents as i', 'rgi.incidentId', 'i.incidentId')
//           .select([
//             'i.incidentId',
//             'i.tenantId',
//             'i.name',
//             'rgi.distanceMeters'
//           ])
//           .where('rgi.loiId', '=', loi.loiId)
//           .where('rgi.userId', '=', loi.userId)
//           .where((eb) =>
//             eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())])
//           )
//           .execute();

//         // Create notification jobs for active incidents
//         for (const incident of incidents) {
//           const shouldEnqueue = await cosmosService.shouldEnqueue(location.userId, incident.incidentId);

//           if (shouldEnqueue) {
//             const job: NotificationJob = {
//               id: generateJobId(),
//               userId: location.userId,
//               incidentId: incident.incidentId,
//               shardId: calculateShardId(location.userId, parseInt(process.env.JOB_SHARDS ?? '16')),
//               status: 'PENDING',
//               createdAt: new Date().toISOString(),
//               updatedAt: new Date().toISOString(),
//               metadata: {
//                 distanceMeters: incident.distanceMeters,
//                 matchType: 'loi_entry',
//                 loiId: loi.loiId
//               }
//             };

//             await cosmosService.createJobIdempotent(job);
//             context.log(`Created LOI entry job for user ${location.userId} and incident ${incident.incidentId}`);
//           }
//         }
//       }
//     }

//   } catch (error) {
//     context.error('Error checking LOI entry', error);
//     throw error;
//   }
// }