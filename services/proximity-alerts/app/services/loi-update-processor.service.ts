import type { ProximityAlertsDIContainer } from '@app/di';
import { validateLoiUpdateEvent } from '@domain/events/validators';
import type { ILoiUpdateProcessorService } from '@domain/interfaces/';
import type { LoiUpdateEvent } from '@domain/types/events';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { extractEventDataValue, createUUIDFromEventData } from '@app/utils/event-helpers';

export class LoiUpdateProcessorService implements ILoiUpdateProcessorService {
  constructor(private readonly container: ProximityAlertsDIContainer) {}

  async processLoiUpdate(event: unknown): Promise<void> {
    const validation = validateLoiUpdateEvent(event);
    if (validation.isValid === false) {
      console.error('Invalid LOI update event', { errors: validation.errors });
      return;
    }

    const loiEvent = validation.data as LoiUpdateEvent;
    if (loiEvent.enabled === false) {
      return;
    }

    const {
      reverseGeofenceService,
      incidentRepository,
      perimeterStateService,
      notificationQueueService,
    } = this.container;

    // Normalize IDs to UUID domain objects
    const loiUUID = createUUIDFromEventData(loiEvent.loiId);
    const userUUID = createUUIDFromEventData(loiEvent.userId);

    if (!loiUUID || !userUUID) {
      console.error('Invalid LOI or user ID in event', {
        loiId: extractEventDataValue(loiEvent.loiId),
        userId: extractEventDataValue(loiEvent.userId),
      });
      return;
    }

    const rgiIncidents = await reverseGeofenceService.findIncidentsForLoi(loiUUID, userUUID);

    if (rgiIncidents.length === 0) {
      return;
    }

    const incidentsWithRadius = await Promise.all(
      rgiIncidents.map(async ({ incidentId, distanceMeters }) => {
        const incident = await incidentRepository.getById(incidentId);
        if (incident === undefined || incident === null) {
          const incId = extractEventDataValue(incidentId);
          throw new NotFoundError(`Incident not found: ${incId}`);
        }
        return { incident, distanceMeters };
      }),
    );

    const transitions = await perimeterStateService.checkPerimeterTransition(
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
        await notificationQueueService.enqueueTransitions(queueItems);
      }
    } catch (error) {
      console.error('Failed to enqueue LOI update notifications', {
        loiId: loiUUID.attributes.value,
        userId: userUUID.attributes.value,
        error,
      });
      throw error;
    }
  }
}
