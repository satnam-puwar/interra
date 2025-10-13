import { EventHubConsumerClient, type Subscription } from '@azure/event-hubs';
import type { ProximityAlertsDIContainer } from '../../di.js';
import type { LocationEvent } from '../../types/events.js';
import { validateLocationEvent } from '../../domain/events/validators.js';
import { calculateRegionId } from '../../domain/geospatial/geohash.js';
import { generateJobId, calculateShardId } from '../../domain/jobs/utils.js';
import { calculateDistance } from '../../domain/geospatial/distance.js';
import type { NotificationJob } from '../../types/jobs.js';

export interface LocationProcessorConfig {
  connectionString: string;
  eventHubName: string;
  consumerGroup: string;
  maxBatchSize: number;
  maxWaitTimeInSeconds: number;
}

export class LocationProcessorService {
  private consumerClient: EventHubConsumerClient;
  private isProcessing = false;
  private subscription: Subscription | undefined;

  constructor(
    private config: LocationProcessorConfig,
    private container: ProximityAlertsDIContainer
  ) {
    this.consumerClient = new EventHubConsumerClient(
      this.config.consumerGroup,
      this.config.connectionString,
      this.config.eventHubName
    );
  }

  async start(): Promise<void> {
    if (this.isProcessing) {
      throw new Error('Location processor is already running');
    }

    this.isProcessing = true;

    this.subscription = this.consumerClient.subscribe({
      processEvents: async (events, context) => {
        await this.processLocationEvents(events, context);
      },
      processError: async (err, context) => {
        console.error(`Error processing events in partition ${context.partitionId}:`, err);
      },
    });

    console.log('Location processor started');
  }

  async stop(): Promise<void> {
    this.isProcessing = false;
    if (this.subscription) {
      await this.subscription.close();
      this.subscription = undefined;
    }
    await this.consumerClient.close();
    console.log('Location processor stopped');
  }

  private async processLocationEvents(events: any[], context: any): Promise<void> {
    if (events.length === 0) {
      return;
    }

    console.log(`Processing ${events.length} location events from partition ${context.partitionId}`);

    const validEvents: LocationEvent[] = [];

    // Validate events
    for (const event of events) {
      try {
        const locationEvent = event.body as LocationEvent;
        const validation = validateLocationEvent(locationEvent);

        if (validation.isValid) {
          validEvents.push(validation.data!);
        } else {
          console.warn('Invalid location event:', validation.errors);
        }
      } catch (error) {
        console.error('Error validating location event:', error);
      }
    }

    if (validEvents.length === 0) {
      console.log('No valid location events to process');
      return;
    }

    // Process each valid event
    for (const locationEvent of validEvents) {
      try {
        await this.processLocationEvent(locationEvent);
      } catch (error) {
        console.error('Error processing location event:', error);
        // Continue processing other events even if one fails
      }
    }

    console.log(`Successfully processed ${validEvents.length} location events`);
  }

  private async processLocationEvent(locationEvent: LocationEvent): Promise<void> {
    const { 
      redisService, 
      cosmosService, 
      databaseService,
      incidentPerimeterService,
      reverseGeofenceService,
      rgiIndexService
    } = this.container;

    const { userId, lat, lon, proximityKm = 2 } = locationEvent;

    // Calculate region ID for geospatial indexing
    const regionId = calculateRegionId(lat, lon, parseInt(process.env.GEOHASH_PRECISION || '5'));

    // Find incidents within proximity
    const incidents = await incidentPerimeterService.findIncidentsWithinPerimeter(
      lat,
      lon,
      proximityKm * 1000 // Convert km to meters
    );

    if (incidents.length === 0) {
      console.log(`No incidents found within ${proximityKm}km of user ${userId}`);
      return;
    }

    console.log(`Found ${incidents.length} incidents within ${proximityKm}km of user ${userId}`);

    // Process each incident
    for (const { incidentId, distanceMeters } of incidents) {
      try {
        // Check if we should enqueue a notification job
        const shouldEnqueue = await cosmosService.shouldEnqueue(userId, incidentId);

        if (!shouldEnqueue) {
          console.log(`Skipping notification for user ${userId} and incident ${incidentId} - already processed`);
          continue;
        }

        // Generate job ID and shard ID
        const jobId = generateJobId();
        const shardId = calculateShardId(userId, parseInt(process.env.JOB_SHARDS || '16'));

        // Create notification job
        const notificationJob: NotificationJob = {
          id: jobId,
          userId,
          incidentId,
          shardId,
          status: 'PENDING',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          metadata: {
            distanceMeters,
            regionId,
            proximityKm,
            lat,
            lon,
            timestamp: locationEvent.timestamp || Date.now(),
          },
        };

        // Store job in Cosmos DB
        await cosmosService.createJobIdempotent(notificationJob);

        // Update Redis with user location for future proximity calculations
        await redisService.geoAdd(
          `user:locations:${regionId}`,
          lon,
          lat,
          userId
        );

        // Store user location with TTL
        const locationKey = `user:location:${userId}`;
        await redisService.hSet(locationKey, 'lat', lat.toString());
        await redisService.hSet(locationKey, 'lon', lon.toString());
        await redisService.hSet(locationKey, 'timestamp', (locationEvent.timestamp || Date.now()).toString());

        // Set TTL for location data (24 hours)
        await redisService.client.expire(locationKey, 86400);

        console.log(`Created notification job ${jobId} for user ${userId} and incident ${incidentId}`);

      } catch (error) {
        console.error(`Error processing incident ${incidentId} for user ${userId}:`, error);
      }
    }

    // Update reverse geofence index for user's locations of interest
    try {
      const activeIncidents = await reverseGeofenceService.findActiveIncidentsForUser(userId);

      if (activeIncidents.length > 0) {
        console.log(`User ${userId} has ${activeIncidents.length} active incidents in their locations of interest`);

        // Update RGI for each LOI that might be affected
        for (const { loiId } of activeIncidents) {
          await rgiIndexService.computeIncidentsForLoi(
            loiId,
            userId,
            lat,
            lon,
            proximityKm * 1000
          );
        }
      }
    } catch (error) {
      console.error(`Error updating reverse geofence index for user ${userId}:`, error);
    }
  }

  async healthCheck(): Promise<void> {
    try {
      // Check if the consumer client is still connected
      await this.consumerClient.getEventHubProperties();
    } catch (error) {
      throw new Error(`Event Hub consumer health check failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}
