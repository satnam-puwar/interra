import { EventHubConsumerClient, type Subscription } from '@azure/event-hubs';
import type { ProximityAlertsDIContainer } from '../../di.js';
import type { LocationEvent } from '../../types/events.js';
import { validateLocationEvent } from '../../domain/events/validators.js';

export interface LocationProcessorConfig {
  connectionString: string;
  eventHubName: string;
  consumerGroup: string;
  maxBatchSize: number;
  maxWaitTimeInSeconds: number;
}

export class LocationProcessorService {
  private readonly consumerClient: EventHubConsumerClient;
  private isProcessing = false;
  private subscription: Subscription | undefined;

  constructor(
    private readonly config: LocationProcessorConfig,
    private readonly container: ProximityAlertsDIContainer,
  ) {
    this.consumerClient = new EventHubConsumerClient(
      this.config.consumerGroup,
      this.config.connectionString,
      this.config.eventHubName,
    );
  }

  async start(): Promise<void> {
    if (this.isProcessing) {
      throw new Error('Location processor is already running');
    }

    this.isProcessing = true;

    // no-op await to satisfy lint rule for async method with side effects only
    await Promise.resolve();

    this.subscription = this.consumerClient.subscribe({
      processEvents: async (events, context) => {
        await this.processLocationEvents(events, context);
      },
      processError: async (err, context) => {
        // no-op await to satisfy lint rule in async handler
        await Promise.resolve();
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

  async processLocationEvents(
    events: Array<{ body?: unknown }>,
    context: { partitionId: string },
  ): Promise<void> {
    if (events.length === 0) {
      return;
    }

    console.log(
      `Processing ${events.length} location events from partition ${context.partitionId}`,
    );

    const validEvents: LocationEvent[] = [];

    // Validate events
    for (const event of events) {
      try {
        const validation = validateLocationEvent(event.body as unknown);

        if (validation.isValid) {
          validEvents.push(validation.data as LocationEvent);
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
      incidentPerimeterService,
      reverseGeofenceService,
      rgiIndexService,
      perimeterStateService,
      incidentRepository,
    } = this.container;

    const { userId, lat, lon, proximityKm = 2 } = locationEvent;

    // Find incidents within proximity (distance computed via PostGIS in repository/service)
    const nearbyIncidents = await incidentPerimeterService.findIncidentsWithinPerimeter(
      lat,
      lon,
      proximityKm * 1000, // Convert km to meters
    );

    if (nearbyIncidents.length === 0) {
      console.log(`No incidents found within ${proximityKm}km of user ${userId}`);
      return;
    }

    console.log(`Found ${nearbyIncidents.length} incidents within ${proximityKm}km of user ${userId}`);

    // Get actual incident details (including radius_meters)
    const incidentsWithRadius = await Promise.all(
      nearbyIncidents.map(async ({ incidentId, distanceMeters }) => {
        const incident = await incidentRepository.getById(incidentId);
        if (!incident) {
          throw new Error(`Incident not found: ${incidentId}`);
        }
        return { incident, distanceMeters };
      })
    );

    // Check perimeter transitions
    const transitions = await perimeterStateService.checkPerimeterTransition(
      userId,
      incidentsWithRadius
    );

    // Process notifications for each transition
    for (const transition of transitions) {
      try {
        if (transition.shouldNotify && transition.notificationType) {
          // Check if we should enqueue a notification job
          const shouldEnqueue = await cosmosService.shouldEnqueue(userId, transition.incidentId);

          if (!shouldEnqueue) {
            console.log(
              `Skipping notification for user ${userId} and incident ${transition.incidentId} - already processed`,
            );
            continue;
          }

          // Enqueue notification
          await cosmosService.enqueueNotification(userId, transition.incidentId, transition.notificationType);
          
          console.log(
            `Enqueued ${transition.notificationType} notification for user ${userId} and incident ${transition.incidentId} (distance ${transition.distanceMeters}m)`,
          );
        }

        // Update Redis with user location for future proximity calculations
        await redisService.geoAdd(`user:locations`, lon, lat, userId);

        // Store user location with TTL
        const locationKey = `user:location:${userId}`;
        await redisService.hSet(locationKey, 'lat', lat.toString());
        await redisService.hSet(locationKey, 'lon', lon.toString());
        const timestampMs = locationEvent.timestamp ?? Date.now();
        await redisService.hSet(locationKey, 'timestamp', timestampMs.toString());

        // Set TTL for location data (24 hours)
        await redisService.client.expire(locationKey, 86400);

        console.log(
          `Processed location for user ${userId} and incident ${transition.incidentId} (${transition.transitionType}, distance ${transition.distanceMeters}m)`,
        );
      } catch (error) {
        console.error(`Error processing incident ${transition.incidentId} for user ${userId}:`, error);
      }
    }

    // Update reverse geofence index for user's locations of interest
    try {
      const activeIncidents = await reverseGeofenceService.findActiveIncidentsForUser(userId);

      if (activeIncidents.length > 0) {
        console.log(
          `User ${userId} has ${activeIncidents.length} active incidents in their locations of interest`,
        );

        // Update RGI for each LOI that might be affected
        for (const { loiId } of activeIncidents) {
          await rgiIndexService.computeIncidentsForLoi(loiId, userId, lat, lon, proximityKm * 1000);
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
      throw new Error(
        `Event Hub consumer health check failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }
}
