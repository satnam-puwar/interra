import type {
  IIncidentRepository,
  ILoiUpdateProcessorService,
  INotificationQueueService,
  IPerimeterStateService,
  IReverseGeofenceService,
} from '@domain/interfaces/';
import type { LoiUpdateEvent } from '@domain/types/events';
import type { ProximityAlertsDIContainer } from '@src/di';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { extractEventDataValue, createUUIDFromEventData } from '@app/utils/event-helpers';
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

  async processLoiUpdate(event: unknown): Promise<void> {
    // Minimal inline validation; detailed validation should live in the entity layer
    if (event == null || typeof event !== 'object') {
      logger.error('Invalid LOI update event');
      return;
    }

    const e = event as Record<string, unknown>;
    const { loiId } = e;
    const { userId } = e;
    const { lat } = e;
    const { lon } = e;
    const { radiusMeters } = e;
    const { enabled } = e;

    if (
      typeof loiId !== 'string' ||
      typeof userId !== 'string' ||
      typeof lat !== 'number' ||
      typeof lon !== 'number' ||
      typeof radiusMeters !== 'number' ||
      typeof enabled !== 'boolean'
    ) {
      logger.error('Invalid LOI update event');
      return;
    }

    const loiEvent = event as LoiUpdateEvent;
    if (loiEvent.enabled === false) {
      return;
    }

    // Normalize IDs to UUID domain objects
    const loiUUID = createUUIDFromEventData(loiEvent.loiId);
    const userUUID = createUUIDFromEventData(loiEvent.userId);

    if (!loiUUID || !userUUID) {
      logger.error(
        {
          loiId: extractEventDataValue(loiEvent.loiId),
          userId: extractEventDataValue(loiEvent.userId),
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

    const transitions = await this.perimeterStateService.checkPerimeterTransition(
      userUUID,
      incidentsWithRadius,
    );

    const queueItems = transitions
      .filter(
        t =>
          t.shouldNotify === true &&
          typeof t.notificationType !== 'undefined' &&
          t.notificationType !== null,
      )
      .map(t => ({
        userId: userUUID,
        incidentId: new UUID(extractEventDataValue(t.incidentId)),
        notificationType: t.notificationType!,
      }));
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
