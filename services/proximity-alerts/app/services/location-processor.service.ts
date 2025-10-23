import { encodeGeohash } from '@app/utils/geohash';
import { EventHubConsumerClient, type Subscription } from '@azure/event-hubs';
import { validateLocationEvent, validateLoiUpdateEvent } from '@domain/events/validators';
import type { ILocationProcessorService, ILoiUpdateProcessorService } from '@domain/interfaces';
import type { LocationEvent, LoiUpdateEvent } from '@domain/types/events';
import { NotFoundError, UnprocessableEntityError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { LocationProcessorDeps } from './location-processor.deps';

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
    // Attach late-bound dependency safely
    (this.container as LocationProcessorDeps).loiUpdateProcessorService = svc;
  }

  async start(): Promise<void> {
    if (this.isProcessing) {
      throw new UnprocessableEntityError('Location processor is already running');
    }

    // Attempt to create subscription; only mark processing=true after success
    try {
      this.subscription = this.consumerClient.subscribe(
        {
          processEvents: async (events, context) => {
            // Extract event bodies from EventHub ReceivedEventData and pass as LocationEvent[]
            const locationEvents = events.map(e => e.body) as LocationEvent[];
            await this.processLocationEvents(locationEvents, {
              sourcePartitionId: context.partitionId,
            });
          },
          processError: async (err, context) => {
            // no-op await to satisfy lint rule in async handler
            await Promise.resolve();
            console.error(`Error processing events in partition ${context.partitionId}:`, err);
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
      console.log('Location processor started');
    } catch (err) {
      // Ensure flag remains false on failure and bubble up
      this.isProcessing = false;
      console.error('Failed to start location processor subscription:', err);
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
    console.log('Location processor stopped');
  }

  async processLocationEvents(
    events: LocationEvent[],
    meta?: { sourcePartitionId?: string },
  ): Promise<void> {
    if (events.length === 0) {
      return;
    }

    const partitionId = meta?.sourcePartitionId ?? 'unknown';
    console.log(`Processing ${events.length} location events from partition ${partitionId}`);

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

        console.warn('Invalid event payload for both LocationEvent and (optional) LoiUpdateEvent');
      } catch (error) {
        console.error('Error validating incoming event:', error);
      }
    }

    if (validLocationEvents.length === 0 && validLoiEvents.length === 0) {
      console.log('No valid events to process');
      return;
    }

    // Process each valid location event
    for (const locationEvent of validLocationEvents) {
      try {
        await this.processLocationEvent(locationEvent);
      } catch (error) {
        console.error('Error processing location event:', error);
        // Continue processing other events even if one fails
      }
    }

    // Process each valid LOI update (optional path)
    if (this.config.enableLoiEventsInLocationStream === true && validLoiEvents.length > 0) {
      const { loiUpdateProcessorService } = this.container;
      for (const loiEvent of validLoiEvents) {
        try {
          await loiUpdateProcessorService?.processLoiUpdate(loiEvent);
        } catch (error) {
          console.error('Error processing LOI update event:', error);
        }
      }
    }

    console.log(
      `Successfully processed ${validLocationEvents.length} location events and ${validLoiEvents.length} LOI events`,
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
    const userIdStr =
      (userId as unknown as { attributes?: { value?: string } })?.attributes?.value ??
      String(userId as unknown as string);
    let userUUID: UUID | undefined;
    if ((userId as unknown as { attributes?: { value?: string } })?.attributes?.value != null) {
      userUUID = userId as unknown as UUID;
    } else {
      try {
        userUUID = new UUID(userIdStr);
      } catch {
        userUUID = undefined;
      }
    }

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

      const distanceMoved = hasLast
        ? computeHaversineDistanceMeters(parseFloat(last.lat), parseFloat(last.lon), lat, lon)
        : Number.POSITIVE_INFINITY; // force catch-up on first run to backfill recent incidents

      const elapsedMs = hasLast ? nowMs - Number(last.timestamp) : Number.POSITIVE_INFINITY;

      if (distanceMoved >= minDistance || elapsedMs >= minIntervalMs) {
        const since = hasLast ? new Date(Number(last.timestamp)) : new Date(nowMs - 60 * 60 * 1000);

        const recentIncidents = await incidentPerimeterService.findRecentIncidentsWithinPerimeter(
          lat,
          lon,
          proximityKm * 1000,
          since,
        );

        if (Array.isArray(recentIncidents) && recentIncidents.length > 0) {
          const incidentsWithRadius = await Promise.all(
            recentIncidents.map(async ({ incidentId, distanceMeters }) => {
              const incident = await incidentRepository.getById(incidentId);
              if (incident == null) {
                const incId = String(incidentId as unknown as string);
                throw new NotFoundError(`Incident not found: ${incId}`);
              }
              return { incident, distanceMeters };
            }),
          );

          const transitions = await perimeterStateService.checkPerimeterTransition(
            userUUID ?? new UUID(userIdStr),
            incidentsWithRadius,
          );

          for (const transition of transitions) {
            try {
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
                await cosmosService.enqueueNotification(
                  userIdStr,
                  transition.incidentId,
                  transition.notificationType as string,
                );
              }
            } catch (err) {
              const incId = String(transition.incidentId);
              console.error('Error processing catch-up incident for user', {
                userId: userIdStr,
                incidentId: incId,
                error: err,
              });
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
      console.error(`Catch-up guardrail execution error for user ${userId}:`, err);
    }

    // Find incidents within proximity (distance computed via PostGIS in repository/service)
    const nearbyIncidents = await incidentPerimeterService.findIncidentsWithinPerimeter(
      lat,
      lon,
      proximityKm * 1000, // Convert km to meters
    );

    if (!Array.isArray(nearbyIncidents) || nearbyIncidents.length === 0) {
      console.log('No incidents found within proximity for user', {
        userId: userIdStr,
        proximityKm,
      });
      return;
    }

    console.log('Found incidents within proximity for user', {
      userId: userIdStr,
      count: nearbyIncidents.length,
      proximityKm,
    });

    // Get actual incident details (including radius_meters)
    const incidentsWithRadius = await Promise.all(
      nearbyIncidents.map(async ({ incidentId, distanceMeters }) => {
        const incident = await incidentRepository.getById(incidentId);
        if (incident == null) {
          const incId = String(incidentId as unknown as string);
          throw new NotFoundError(`Incident not found: ${incId}`);
        }
        return { incident, distanceMeters };
      }),
    );

    // Check perimeter transitions
    const transitions = await perimeterStateService.checkPerimeterTransition(
      userUUID ?? new UUID(userIdStr),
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

      // Resolve user UUID safely
      let resolvedUser: UUID | undefined = userUUID;
      if (!resolvedUser) {
        try {
          resolvedUser = new UUID(userIdStr);
        } catch {
          resolvedUser = undefined;
        }
      }
      if (!resolvedUser) {
        skippedInvalidIds++;
        console.warn('Skipping transition due to invalid userId', { userId: userIdStr });
        continue;
      }

      // Resolve incident UUID safely
      const incidentIdStr = String(
        (t.incidentId as unknown as { attributes?: { value?: string } })?.attributes?.value ??
          (t.incidentId as unknown as string),
      );
      let resolvedIncident: UUID | undefined;
      try {
        resolvedIncident = new UUID(incidentIdStr);
      } catch {
        resolvedIncident = undefined;
      }
      if (!resolvedIncident) {
        skippedInvalidIds++;
        console.warn('Skipping transition due to invalid incidentId', {
          incidentId: incidentIdStr,
        });
        continue;
      }

      queueItems.push({
        userId: resolvedUser,
        incidentId: resolvedIncident,
        notificationType: t.notificationType as string,
      });
    }
    if (skippedInvalidIds > 0) {
      console.warn(`Skipped ${skippedInvalidIds} transition(s) due to invalid user/incident IDs`);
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
    try {
      if (userUUID == null) {
        console.warn('Invalid user UUID; attempting reverse geofence update with raw userId', {
          userId: userIdStr,
        });
        type ActiveIncident = { loiId: UUID } | { loiId: string } | { loiId: unknown };
        let activeIncidents: Array<ActiveIncident> = [];
        const maybeFind = (
          reverseGeofenceService as
            | {
                findActiveIncidentsForUser?: (
                  id: unknown,
                ) => Promise<Array<ActiveIncident>> | Array<ActiveIncident>;
              }
            | undefined
        )?.findActiveIncidentsForUser;
        if (typeof maybeFind === 'function') {
          try {
            const result = await maybeFind(userId as unknown);
            activeIncidents = Array.isArray(result) ? result : [];
          } catch (e) {
            console.error('Fallback reverse geofence lookup failed', e);
          }
        }

        if (activeIncidents.length > 0) {
          console.log('User has active incidents in their locations of interest', {
            userId: userIdStr,
            count: activeIncidents.length,
          });

          for (const { loiId } of activeIncidents) {
            const maybeCompute = (
              rgiIndexService as
                | {
                    computeIncidentsForLoi?: (
                      loiId: unknown,
                      userId: unknown,
                      lat: number,
                      lon: number,
                      radiusMeters: number,
                    ) => Promise<void>;
                  }
                | undefined
            )?.computeIncidentsForLoi;
            if (typeof maybeCompute === 'function') {
              try {
                await maybeCompute(
                  loiId as unknown,
                  userId as unknown,
                  lat,
                  lon,
                  proximityKm * 1000,
                );
              } catch (e) {
                console.error('Fallback RGI compute failed', e);
              }
            }
          }
        }
      } else {
        const activeIncidents = await reverseGeofenceService.findActiveIncidentsForUser(userUUID);

        if (activeIncidents.length > 0) {
          console.log('User has active incidents in their locations of interest', {
            userId: userIdStr,
            count: activeIncidents.length,
          });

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
      console.error('Error updating reverse geofence index for user', {
        userId: userIdStr,
        error,
      });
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

function computeHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const R = 6371000; // meters
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
