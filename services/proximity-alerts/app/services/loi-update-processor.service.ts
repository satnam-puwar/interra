import type {
  IIncidentRepository,
  ILoiUpdateProcessorService,
  INotificationQueueService,
  IPerimeterStateService,
  IReverseGeofenceService,
} from '@domain/interfaces/';
import type { LoiUpdateEvent, PerimeterNotificationType } from '@domain/types/events';
import type { ProximityAlertsDIContainer } from '@src/di';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { extractEventDataValue, createUUIDFromEventData, type EventDataValue } from '@app/utils/event-helpers';
import pino from 'pino';
import { getEnvironment } from '@infrastructure/config/environment';

const logger = pino({
  level: getEnvironment().logLevel,
  base: { service: 'loi-update-processor' },
});

export interface LoiUpdateProcessorDeps {
  reverseGeofenceService: IReverseGeofenceService;
  incidentRepository: IIncidentRepository;
  perimeterStateService: IPerimeterStateService;
  notificationQueueService: INotificationQueueService;
}

export class LoiUpdateProcessorService implements ILoiUpdateProcessorService {
  private readonly reverseGeofenceService: IReverseGeofenceService;
  private readonly incidentRepository: IIncidentRepository;
  private readonly perimeterStateService: IPerimeterStateService;
  private readonly notificationQueueService: INotificationQueueService;

  constructor(deps: LoiUpdateProcessorDeps) {
    this.reverseGeofenceService = deps.reverseGeofenceService;
    this.incidentRepository = deps.incidentRepository;
    this.perimeterStateService = deps.perimeterStateService;
    this.notificationQueueService = deps.notificationQueueService;
  }

  static fromContainer(container: ProximityAlertsDIContainer): LoiUpdateProcessorService {
    return new LoiUpdateProcessorService({
      reverseGeofenceService: container.reverseGeofenceService,
      incidentRepository: container.incidentRepository,
      perimeterStateService: container.perimeterStateService,
      notificationQueueService: container.notificationQueueService,
    });
  }

  async processLoiUpdate(event: LoiUpdateEvent): Promise<void> {
    if (event.enabled === false) {
      return;
    }

    // Normalize IDs to UUID domain objects
    const loiUUID = createUUIDFromEventData(event.loiId);
    const userUUID = createUUIDFromEventData(event.userId);

    if (!loiUUID || !userUUID) {
      logger.error(
        {
          loiId: extractEventDataValue(event.loiId),
          userId: extractEventDataValue(event.userId),
        },
        'Invalid LOI or user ID in event',
      );
      return;
    }

    const rgiIncidents = await this.reverseGeofenceService.findIncidentsForLoi(loiUUID, userUUID);

    if (rgiIncidents.length === 0) {
      return;
    }

    const incidentsWithRadius = await Promise.all(
      rgiIncidents.map(async ({ incidentId, distanceMeters }) => {
        const incident = await this.incidentRepository.getById(incidentId);
        if (incident === null) {
          const incId = extractEventDataValue(incidentId);
          throw new NotFoundError(`Incident not found: ${incId}`);
        }
        return { incident, distanceMeters };
      }),
    );

    const transitions = await this.perimeterStateService.checkPerimeterTransition(userUUID, incidentsWithRadius);

    const queueItems: Array<{ userId: UUID; incidentId: UUID; notificationType: PerimeterNotificationType }> = [];
    for (const t of transitions) {
      if (t.shouldNotify !== true || !t.notificationType) continue;

      queueItems.push({
        userId: userUUID,
        incidentId: new UUID(extractEventDataValue(t.incidentId)),
        notificationType: t.notificationType,
      });
    }
    try {
      if (queueItems.length > 0) {
        await this.notificationQueueService.enqueueTransitions(queueItems);
      }
    } catch (error) {
      logger.error(
        {
          loiId: loiUUID.attributes.value,
          userId: userUUID.attributes.value,
          error,
        },
        'Failed to enqueue LOI update notifications',
      );
      throw error;
    }
  }
}

/**
 * Validates if payload is a valid LoiUpdateEvent
 * This function should be called before passing events to processLoiUpdate
 */
export function isValidLoiUpdateEvent(payload: unknown): payload is LoiUpdateEvent {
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
