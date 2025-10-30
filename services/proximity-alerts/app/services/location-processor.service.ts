import { encodeGeohash } from '@app/utils/geohash';
import {
  EventHubConsumerClient,
  type PartitionContext,
  type ReceivedEventData,
  type Subscription,
} from '@azure/event-hubs';
import { validateLocationEvent, validateLoiUpdateEvent } from '@domain/events/validators';
import type {
  ILocationProcessorService,
  ILoiUpdateProcessorService,
  Incident,
} from '@domain/interfaces';
import type { LocationEvent, LoiUpdateEvent } from '@domain/types/events';
import { UnprocessableEntityError } from '@intterra/errors';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { LocationProcessorDeps } from './location-processor.deps';
import { extractEventDataValue, createUUIDFromEventData } from '@app/utils/event-helpers';
import pino from 'pino';
import { getEnvironment } from '@infrastructure/config/environment';

const logger = pino({
  level: getEnvironment().logLevel,
  base: { service: 'location-processor' },
});

export interface LocationProcessorConfig {
  connectionString: string;
  eventHubName: string;
  consumerGroup: string;
  maxBatchSize: number;
  maxWaitTimeInSeconds: number;
  catchupMinDistanceMeters: number;
  catchupMinIntervalMs: number;
  userLocationsGeohashPrecision: number;
  enableLoiEventsInLocationStream?: boolean;
}
export class LocationProcessorService implements ILocationProcessorService {
  private readonly consumerClient: EventHubConsumerClient;
  private isProcessing = false;
  private subscription: Subscription | undefined;
  private loiUpdateProcessorService?: ILoiUpdateProcessorService;

  constructor(
    private readonly config: LocationProcessorConfig,
    private readonly container: LocationProcessorDeps,
  ) {
    this.consumerClient = new EventHubConsumerClient(
      this.config.consumerGroup,
      this.config.connectionString,
      this.config.eventHubName,
    );
  }

  public setLoiUpdateProcessorService(svc: ILoiUpdateProcessorService): void {
    // Attach late-bound dependency without mutating container
    this.loiUpdateProcessorService = svc;
  }

  async start(): Promise<void> {
    if (this.isProcessing) {
      throw new UnprocessableEntityError('Location processor is already running');
    }

    // Attempt to create subscription; only mark processing=true after success
    try {
      this.subscription = this.consumerClient.subscribe(
        {
          processEvents: async (
            events: ReceivedEventData[],
            context: PartitionContext,
          ): Promise<void> => {
            // Extract event bodies from EventHub ReceivedEventData and pass as LocationEvent[]
            const locationEvents = events.map((e: ReceivedEventData) => e.body) as LocationEvent[];
            await this.processLocationEvents(locationEvents, {
              sourcePartitionId: context.partitionId,
            });
          },
          processError: async (err: Error, context: PartitionContext): Promise<void> => {
            // no-op await to satisfy lint rule in async handler
            await Promise.resolve();
            logger.error(
              { partitionId: context?.partitionId, error: err },
              'Error processing events in partition',
            );
          },
        },
        {
          maxBatchSize: this.config.maxBatchSize,
          maxWaitTimeInSeconds: this.config.maxWaitTimeInSeconds,
        },
      );
      // Validate connectivity to Event Hub (await ensures lint compliance and fails fast if misconfigured)
      await this.consumerClient.getEventHubProperties();
      this.isProcessing = true;
      logger.info('Location processor started successfully');
    } catch (err) {
      // Ensure flag remains false on failure and bubble up
      this.isProcessing = false;
      logger.error({ error: err }, 'Failed to start location processor subscription');
      throw err;
    }
  }

  async stop(): Promise<void> {
    this.isProcessing = false;
    if (this.subscription != null) {
      await this.subscription.close();
      this.subscription = undefined;
    }
    await this.consumerClient.close();
    logger.info('Location processor stopped');
  }

  async processLocationEvents(
    events: LocationEvent[],
    meta?: { sourcePartitionId?: string },
  ): Promise<void> {
    if (events.length === 0) {
      return;
    }

    const partitionId = meta?.sourcePartitionId ?? 'unknown';
    logger.info({ eventCount: events.length, partitionId }, 'Processing location events');

    const validLocationEvents: LocationEvent[] = [];
    const validLoiEvents: LoiUpdateEvent[] = [];

    // Validate and route events
    for (const event of events) {
      const payload: unknown = event;
      try {
        const loc = validateLocationEvent(payload);
        if (loc.isValid === true && loc.data !== undefined) {
          validLocationEvents.push(loc.data);
          continue;
        }

        if (this.config.enableLoiEventsInLocationStream === true) {
          const loi = validateLoiUpdateEvent(payload);
          if (loi.isValid === true && loi.data !== undefined) {
            validLoiEvents.push(loi.data);
            continue;
          }
        }

        logger.warn('Invalid event payload for both LocationEvent and (optional) LoiUpdateEvent');
      } catch (error) {
        logger.error({ error }, 'Error validating incoming event');
      }
    }

    if (validLocationEvents.length === 0 && validLoiEvents.length === 0) {
      logger.info('No valid events to process');
      return;
    }

    // Process each valid location event
    for (const locationEvent of validLocationEvents) {
      try {
        await this.processLocationEvent(locationEvent);
      } catch (error) {
        logger.error({ error, userId: locationEvent.userId }, 'Error processing location event');
        // Continue processing other events even if one fails
      }
    }

    // Process each valid LOI update (optional path)
    if (this.config.enableLoiEventsInLocationStream === true && validLoiEvents.length > 0) {
      const { loiUpdateProcessorService } = this;
      if (loiUpdateProcessorService == null) {
        logger.warn(
          {
            enableLoiEventsInLocationStream: this.config.enableLoiEventsInLocationStream,
            loiEventCount: validLoiEvents.length,
          },
          'LOI events present but loiUpdateProcessorService is not configured; skipping LOI processing',
        );
        // Skip LOI processing path when service is missing
        return;
      }
      for (const loiEvent of validLoiEvents) {
        try {
          await loiUpdateProcessorService?.processLoiUpdate(loiEvent);
        } catch (error) {
          logger.error({ error, loiId: loiEvent.loiId }, 'Error processing LOI update event');
        }
      }
    }

    logger.info(
      {
        locationEventCount: validLocationEvents.length,
        loiEventCount: validLoiEvents.length,
      },
      'Successfully processed events',
    );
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
      notificationQueueService,
    } = this.container;

    const { userId, lat, lon, proximityKm = 2 } = locationEvent;
    // Convert string ID from event to UUID for internal processing
    const userIdStr = extractEventDataValue(userId);
    const userUUID = createUUIDFromEventData(userId);

    // Catch-up guardrail: run a targeted recent-incidents query if significant movement or time elapsed
    try {
      const catchupKey = `user:catchup:${userIdStr}`;
      const last = await redisService.hGetAll(catchupKey);
      const nowMs = Date.now();
      const minDistance = this.config.catchupMinDistanceMeters;
      const minIntervalMs = this.config.catchupMinIntervalMs;

      const hasLast =
        last != null &&
        Object.keys(last).length > 0 &&
        (last.lat ?? '') !== '' &&
        (last.lon ?? '') !== '' &&
        (last.timestamp ?? '') !== '';

      // Calculate distance using simple approximation (much faster than Haversine)
      // This is for catch-up guardrail only - real distance is calculated by PostGIS
      // For catch-up purposes, we just need to detect "significant movement"
      const distanceMoved = hasLast
        ? ((): number => {
            const lastLat = parseFloat(last.lat);
            const lastLon = parseFloat(last.lon);
            const latDiff = lat - lastLat;
            const lonDiff = lon - lastLon;
            const avgLat = (lat + lastLat) / 2;
            // Equirectangular approximation: good enough for catch-up check
            const x = lonDiff * Math.cos((avgLat * Math.PI) / 180);
            const y = latDiff;
            return Math.sqrt(x * x + y * y) * 111_320; // meters per degree
          })()
        : Number.POSITIVE_INFINITY; // force catch-up on first run to backfill recent incidents

      const elapsedMs = hasLast ? nowMs - Number(last.timestamp) : Number.POSITIVE_INFINITY;

      if (distanceMoved >= minDistance || elapsedMs >= minIntervalMs) {
        // Guard: skip catch-up processing if user UUID is invalid
        if (userUUID == null) {
          logger.warn(
            { userId: userIdStr },
            'Skipping catch-up: invalid user UUID (not a valid UUID string)',
          );
        } else {
          const since = hasLast
            ? new Date(Number(last.timestamp))
            : new Date(nowMs - 60 * 60 * 1000);

          const recentIncidents = await incidentPerimeterService.findRecentIncidentsWithinPerimeter(
            lat,
            lon,
            proximityKm * 1000,
            since,
          );

          if (Array.isArray(recentIncidents) && recentIncidents.length > 0) {
            const incidentsWithRadius: Array<{ incident: Incident; distanceMeters: number }> = [];
            for (const { incidentId, distanceMeters } of recentIncidents) {
              const incident = await incidentRepository.getById(incidentId);
              if (incident == null) {
                const incId = extractEventDataValue(incidentId);
                logger.error({ incidentId: incId }, 'Incident lookup returned null');
                continue;
              }
              incidentsWithRadius.push({ incident, distanceMeters });
            }

            const transitions = await perimeterStateService.checkPerimeterTransition(
              userUUID,
              incidentsWithRadius,
            );

            const queueItems: Array<{ userId: UUID; incidentId: UUID; notificationType: string }> =
              [];
            for (const transition of transitions) {
              const hasType =
                typeof transition.notificationType === 'string' &&
                transition.notificationType.length > 0;
              if (transition.shouldNotify === true && hasType) {
                const shouldEnqueue = await cosmosService.shouldEnqueue(
                  userIdStr,
                  transition.incidentId,
                );
                if (shouldEnqueue !== true) {
                  continue;
                }

                const resolvedIncident = createUUIDFromEventData(transition.incidentId);
                if (!resolvedIncident) {
                  const incId = extractEventDataValue(transition.incidentId);
                  logger.warn(
                    { incidentId: incId },
                    'Skipping catch-up transition due to invalid incidentId',
                  );
                  continue;
                }

                // userUUID is non-null here by guard above
                const resolvedUser: UUID = userUUID;

                queueItems.push({
                  userId: resolvedUser,
                  incidentId: resolvedIncident,
                  notificationType: transition.notificationType as string,
                });
              }
            }

            if (queueItems.length > 0) {
              await notificationQueueService.enqueueTransitions(queueItems);
            }
          }
        }

        // update catch-up state
        await redisService.hSet(catchupKey, 'lat', lat.toString());
        await redisService.hSet(catchupKey, 'lon', lon.toString());
        await redisService.hSet(catchupKey, 'timestamp', nowMs.toString());
        await redisService.client.expire(catchupKey, 86400);
      }
    } catch (err) {
      logger.error({ userId, error: err }, 'Catch-up guardrail execution error for user');
    }

    // Find incidents within proximity (distance computed via PostGIS in repository/service)
    const nearbyIncidents = await incidentPerimeterService.findIncidentsWithinPerimeter(
      lat,
      lon,
      proximityKm * 1000, // Convert km to meters
    );

    if (!Array.isArray(nearbyIncidents) || nearbyIncidents.length === 0) {
      logger.info(
        { userId: userIdStr, proximityKm },
        'No incidents found within proximity for user',
      );
      return;
    }

    logger.info(
      { userId: userIdStr, count: nearbyIncidents.length, proximityKm },
      'Found incidents within proximity for user',
    );

    // Get actual incident details (including radius_meters)
    const incidentsWithRadius: Array<{ incident: Incident; distanceMeters: number }> = [];
    for (const { incidentId, distanceMeters } of nearbyIncidents) {
      const incident = await incidentRepository.getById(incidentId);
      if (incident == null) {
        const incId = extractEventDataValue(incidentId);
        logger.error({ incidentId: incId }, 'Incident lookup returned null');
        continue;
      }
      incidentsWithRadius.push({ incident, distanceMeters });
    }

    // Check perimeter transitions - guard invalid UUIDs
    if (userUUID == null) {
      logger.warn({ userId: userIdStr }, 'Skipping perimeter transition check: invalid userId');
      return;
    }
    const transitions = await perimeterStateService.checkPerimeterTransition(
      userUUID,
      incidentsWithRadius,
    );

    // Deduplicate and enqueue notifications in a batch
    const queueItems: Array<{ userId: UUID; incidentId: UUID; notificationType: string }> = [];
    let skippedInvalidIds = 0;
    for (const t of transitions) {
      const hasNotifyType =
        t.shouldNotify === true &&
        typeof t.notificationType === 'string' &&
        t.notificationType.length > 0;
      if (!hasNotifyType) continue;

      // userUUID is guaranteed non-null above
      const resolvedUser: UUID = userUUID;

      // Resolve incident UUID safely
      const incidentIdStr = extractEventDataValue(t.incidentId);
      const resolvedIncident = createUUIDFromEventData(t.incidentId);
      if (!resolvedIncident) {
        skippedInvalidIds++;
        logger.warn({ incidentId: incidentIdStr }, 'Skipping transition due to invalid incidentId');
        continue;
      }

      // Deduplicate like catch-up path
      const shouldEnqueue = await cosmosService.shouldEnqueue(userIdStr, t.incidentId);
      if (shouldEnqueue !== true) {
        continue;
      }

      queueItems.push({
        userId: resolvedUser,
        incidentId: resolvedIncident,
        notificationType: t.notificationType as string,
      });
    }
    if (skippedInvalidIds > 0) {
      logger.warn(
        { skippedCount: skippedInvalidIds },
        'Skipped transitions due to invalid user/incident IDs',
      );
    }
    if (queueItems.length > 0) {
      await notificationQueueService.enqueueTransitions(queueItems);
    }

    // Update Redis with user location in sharded region GeoSet
    const regionId = encodeGeohash(lat, lon, this.config.userLocationsGeohashPrecision);
    await redisService.geoAdd(`user_locations:${regionId}`, lon, lat, userIdStr);

    // Store user location with TTL
    const locationKey = `user:location:${userIdStr}`;
    await redisService.hSet(locationKey, 'lat', lat.toString());
    await redisService.hSet(locationKey, 'lon', lon.toString());
    const timestampMs = locationEvent.timestamp ?? Date.now();
    await redisService.hSet(locationKey, 'timestamp', timestampMs.toString());

    // Set TTL for location data (24 hours)
    await redisService.client.expire(locationKey, 86400);

    // Update reverse geofence index for user's locations of interest
    // Only proceed if we have a valid userUUID (required by service interfaces)
    try {
      if (userUUID == null) {
        logger.warn(
          { userId: userIdStr },
          'Skipping RGI update: invalid user UUID (not a valid UUID string)',
        );
      } else {
        const activeIncidents = await reverseGeofenceService.findActiveIncidentsForUser(userUUID);

        if (activeIncidents.length > 0) {
          logger.info(
            { userId: userIdStr, count: activeIncidents.length },
            'User has active incidents in their locations of interest',
          );

          // Update RGI for each LOI that might be affected
          for (const { loiId } of activeIncidents) {
            await rgiIndexService.computeIncidentsForLoi(
              loiId,
              userUUID,
              lat,
              lon,
              proximityKm * 1000,
            );
          }
        }
      }
    } catch (error) {
      logger.error({ userId: userIdStr, error }, 'Error updating reverse geofence index for user');
    }
  }

  async healthCheck(): Promise<void> {
    try {
      // Check if the consumer client is still connected
      await this.consumerClient.getEventHubProperties();
    } catch (error) {
      throw new UnprocessableEntityError(
        `Event Hub consumer health check failed: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      );
    }
  }
}
