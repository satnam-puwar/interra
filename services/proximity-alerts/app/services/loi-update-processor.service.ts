import type { ProximityAlertsDIContainer } from '@app/di';
import { validateLoiUpdateEvent } from '@domain/events/validators';
import type { ILoiUpdateProcessorService } from '@domain/interfaces/';
import type { LoiUpdateEvent } from '@domain/types/events';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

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
    const loiUUID = new UUID(String(loiEvent.loiId));
    const userUUID = new UUID(String(loiEvent.userId));

    const rgiIncidents = await reverseGeofenceService.findIncidentsForLoi(loiUUID, userUUID);

    if (rgiIncidents.length === 0) {
      return;
    }

    const incidentsWithRadius = await Promise.all(
      rgiIncidents.map(async ({ incidentId, distanceMeters }) => {
        const incident = await incidentRepository.getById(incidentId);
        if (incident === undefined || incident === null) {
          const incId = String(
            (incidentId as unknown as { attributes?: { value?: string } })?.attributes?.value ??
              (incidentId as unknown as string),
          );
          throw new NotFoundError(`Incident not found: ${incId}`);
        }
        return { incident, distanceMeters };
      }),
    );

    const userIdStr = userUUID.attributes.value;
    const transitions = await perimeterStateService.checkPerimeterTransition(
      userIdStr,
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
        incidentId: new UUID(
          String(
            (t.incidentId as unknown as { attributes?: { value?: string } })?.attributes?.value ??
              (t.incidentId as unknown as string),
          ),
        ),
        notificationType: t.notificationType!,
      }));
    try {
      if (queueItems.length > 0) {
        await notificationQueueService.enqueueTransitions(queueItems);
      }
    } catch (error) {
      console.error('Failed to enqueue LOI update notifications', {
        loiId: loiUUID.attributes.value,
        userId: userIdStr,
        error,
      });
      throw error;
    }
  }
}
