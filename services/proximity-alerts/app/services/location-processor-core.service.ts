import { encodeGeohash } from '@app/utils/geohash';
import type { LocationEvent, LoiUpdateEvent } from '@domain/types/events';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  IProcessorCoreService,
  ILoiUpdateProcessorService,
  Incident,
  IIncidentPerimeterService,
  IIncidentRepository,
  INotificationQueueService,
  IPerimeterStateService,
  IKeyValueService,
  IReverseGeofenceService,
  IRGIIndexService,
} from '@domain/interfaces';
import { extractEventDataValue, createUUIDFromEventData } from '@app/utils/event-helpers';
import type { EventDataValue } from '@app/utils/event-helpers';
import pino from 'pino';
import { getEnvironment } from '@infrastructure/config/environment';

const logger = pino({
  level: getEnvironment().logLevel,
  base: { service: 'location-processor-core' },
});

export interface LocationProcessorCoreConfig {
  catchupMinDistanceMeters: number;
  catchupMinIntervalMs: number;
  userLocationsGeohashPrecision: number;
  enableLoiEventsInLocationStream?: boolean;
}

export interface LocationProcessorDeps {
  redisService: IKeyValueService;
  incidentPerimeterService: IIncidentPerimeterService;
  reverseGeofenceService: IReverseGeofenceService;
  rgiIndexService: IRGIIndexService;
  perimeterStateService: IPerimeterStateService;
  incidentRepository: IIncidentRepository;
  notificationQueueService: INotificationQueueService;
  loiUpdateProcessorService?: ILoiUpdateProcessorService;
}

/**
 * Core location processing service - pure business logic without EventHub consumer
 * This service handles the actual processing of location events and is used by:
 * - Azure Functions v4 Event Hub trigger (AF2)
 * - Traditional EventHub consumer (LocationProcessorService wrapper)
 */
export class LocationProcessorCoreService implements IProcessorCoreService<LocationEvent> {
  private loiUpdateProcessorService?: ILoiUpdateProcessorService;

  constructor(
    private readonly config: LocationProcessorCoreConfig,
    private readonly container: LocationProcessorDeps,
  ) {}

  public setLoiUpdateProcessorService(svc: ILoiUpdateProcessorService): void {
    this.loiUpdateProcessorService = svc;
  }

  // Generic processor contract compatibility
  async processEvents(
    events: LocationEvent[],
    meta?: { sourcePartitionId?: string },
  ): Promise<void> {
    return this.processLocationEvents(events, meta);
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

    // Validate and route events (inline lightweight guards)
    for (const event of events) {
      const payload: unknown = event;
      try {
        // If LOI-in-location-stream is enabled, prefer routing LOI events first
        if (
          this.config.enableLoiEventsInLocationStream === true &&
          isValidLoiUpdateEvent(payload)
        ) {
          validLoiEvents.push(payload as LoiUpdateEvent);
          continue;
        }

        if (isValidLocationEvent(payload)) {
          validLocationEvents.push(payload as LocationEvent);
          continue;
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
      } else {
        for (const loiEvent of validLoiEvents) {
          try {
            await loiUpdateProcessorService.processLoiUpdate(loiEvent);
          } catch (error) {
            logger.error({ error, loiId: loiEvent.loiId }, 'Error processing LOI update event');
          }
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
      incidentPerimeterService,
      reverseGeofenceService,
      rgiIndexService,
      perimeterStateService,
      incidentRepository,
      notificationQueueService,
    } = this.container;

    const { userId, lat, lon, proximityKm = 2 } = locationEvent;
    const userIdStr = extractEventDataValue(userId);
    const userUUID = createUUIDFromEventData(userId);

    // Catch-up guardrail: run a targeted recent-incidents query if significant movement or time elapsed
    try {
      const catchupKey = `user:catchup:${userIdStr}`;
      const last = await redisService.getAllFields(catchupKey);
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
        ? ((): number => {
            const lastLat = parseFloat(last.lat);
            const lastLon = parseFloat(last.lon);
            // More accurate Haversine formula for distance calculation
            const R = 6371e3; // Earth's mean radius in meters
            const phi1 = (lastLat * Math.PI) / 180;
            const phi2 = (lat * Math.PI) / 180;
            const deltaPhi = ((lat - lastLat) * Math.PI) / 180;
            const deltaLambda = ((lon - lastLon) * Math.PI) / 180;
            const a =
              Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
              Math.cos(phi1) *
                Math.cos(phi2) *
                Math.sin(deltaLambda / 2) *
                Math.sin(deltaLambda / 2);
            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            return R * c; // in meters
          })()
        : Number.POSITIVE_INFINITY;

      const elapsedMs = hasLast
        ? ((): number => {
            // Handle invalid timestamp by treating it as old
            const lastTimestamp = Number(last.timestamp);
            return Number.isFinite(lastTimestamp)
              ? nowMs - lastTimestamp
              : Number.POSITIVE_INFINITY;
          })()
        : Number.POSITIVE_INFINITY;

      if (distanceMoved >= minDistance || elapsedMs >= minIntervalMs) {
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
                // Ensure dedupe key uses the incident UUID string, not an object
                createUUIDFromEventData(transition.incidentId);
                // Deduplication is handled inside NotificationQueueService via repositories

                const resolvedIncident = createUUIDFromEventData(transition.incidentId);
                if (!resolvedIncident) {
                  const incId = extractEventDataValue(transition.incidentId);
                  logger.warn(
                    { incidentId: incId },
                    'Skipping catch-up transition due to invalid incidentId',
                  );
                  continue;
                }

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

        await redisService.setField(catchupKey, 'lat', lat.toString());
        await redisService.setField(catchupKey, 'lon', lon.toString());
        await redisService.setField(catchupKey, 'timestamp', nowMs.toString());
        await redisService.expire(catchupKey, 86400);
      }
    } catch (err) {
      logger.error({ userId, error: err }, 'Catch-up guardrail execution error for user');
    }

    const nearbyIncidents = await incidentPerimeterService.findIncidentsWithinPerimeter(
      lat,
      lon,
      proximityKm * 1000,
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

    if (userUUID == null) {
      logger.warn({ userId: userIdStr }, 'Skipping perimeter transition check: invalid userId');
      return;
    }
    const transitions = await perimeterStateService.checkPerimeterTransition(
      userUUID,
      incidentsWithRadius,
    );

    const queueItems: Array<{ userId: UUID; incidentId: UUID; notificationType: string }> = [];
    let skippedInvalidIds = 0;
    for (const t of transitions) {
      const hasNotifyType =
        t.shouldNotify === true &&
        typeof t.notificationType === 'string' &&
        t.notificationType.length > 0;
      if (!hasNotifyType) continue;

      const resolvedUser: UUID = userUUID;
      const incidentIdStr = extractEventDataValue(t.incidentId);
      const resolvedIncident = createUUIDFromEventData(t.incidentId);
      if (!resolvedIncident) {
        skippedInvalidIds++;
        logger.warn({ incidentId: incidentIdStr }, 'Skipping transition due to invalid incidentId');
        continue;
      }

      // Ensure dedupe key uses the incident UUID string, not an object
      // Deduplication is handled inside NotificationQueueService via repositories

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

    // Persist user location in Redis; failures should not stop overall processing
    const regionId = encodeGeohash(lat, lon, this.config.userLocationsGeohashPrecision);
    try {
      await redisService.geoAdd(`user_locations:${regionId}`, lon, lat, userIdStr);

      const locationKey = `user:location:${userIdStr}`;
      await redisService.setField(locationKey, 'lat', lat.toString());
      await redisService.setField(locationKey, 'lon', lon.toString());
      const timestampMs = locationEvent.timestamp ?? Date.now();
      await redisService.setField(locationKey, 'timestamp', timestampMs.toString());
      await redisService.expire(locationKey, 86400);
    } catch (error) {
      logger.error(
        { userId: userIdStr, regionId, error },
        'Error persisting user location in Redis',
      );
    }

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
}

// Inline, minimal runtime guards to keep processing robust without shared validators
function isValidLocationEvent(payload: unknown): payload is LocationEvent {
  if (payload == null || typeof payload !== 'object') return false;
  const e = payload as Record<string, unknown>;
  const { userId } = e;
  const { lat } = e;
  const { lon } = e;
  const { proximityKm } = e;

  const userIdValue = extractEventDataValue(userId as EventDataValue);
  if (typeof userIdValue !== 'string' || userIdValue.length === 0) return false;
  if (typeof lat !== 'number' || lat < -90 || lat > 90) return false;
  if (typeof lon !== 'number' || lon < -180 || lon > 180) return false;
  if (proximityKm !== undefined && (typeof proximityKm !== 'number' || proximityKm <= 0)) {
    return false;
  }
  return true;
}

function isValidLoiUpdateEvent(payload: unknown): payload is LoiUpdateEvent {
  if (payload == null || typeof payload !== 'object') return false;
  const e = payload as Record<string, unknown>;
  const { loiId } = e;
  const { userId } = e;
  const { lat } = e;
  const { lon } = e;
  const { radiusMeters } = e;
  const { enabled } = e;

  const loiIdValue = extractEventDataValue(loiId as EventDataValue);
  if (typeof loiIdValue !== 'string' || loiIdValue.length === 0) return false;
  const userIdValue = extractEventDataValue(userId as EventDataValue);
  if (typeof userIdValue !== 'string' || userIdValue.length === 0) return false;
  if (typeof lat !== 'number' || lat < -90 || lat > 90) return false;
  if (typeof lon !== 'number' || lon < -180 || lon > 180) return false;
  if (typeof radiusMeters !== 'number' || radiusMeters <= 0) return false;
  if (typeof enabled !== 'boolean') return false;
  return true;
}
