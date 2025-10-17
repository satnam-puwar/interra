import type { LoiUpdateEvent } from '../../domain/types/events.js';
import { validateLoiUpdateEvent } from '../../domain/events/validators.js';
import type { ProximityAlertsDIContainer } from '../di.js';
import { UUID } from '@intterra/shared-domain/value-objects';

export class LoiUpdateProcessorService {
  constructor(private readonly container: ProximityAlertsDIContainer) {}

  async processLoiUpdate(event: unknown): Promise<void> {
    const validation = validateLoiUpdateEvent(event);
    if (!validation.isValid) {
      console.warn('Invalid LOI update event:', validation.errors);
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
    const rgiIncidents = await reverseGeofenceService.findIncidentsForLoi(
      new UUID(String(loiEvent.loiId)),
      new UUID(String(loiEvent.userId)),
    );

    if (rgiIncidents.length === 0) {
      return;
    }

    const incidentsWithRadius = await Promise.all(
      rgiIncidents.map(async ({ incidentId, distanceMeters }) => {
        const incident = await incidentRepository.getById(incidentId);
        if (!incident) {
          const incId = String(incidentId as unknown as string);
          throw new Error(`Incident not found: ${incId}`);
        }
        return { incident, distanceMeters };
      }),
    );

    const transitions = await perimeterStateService.checkPerimeterTransition(
      (loiEvent.userId as unknown as { attributes?: { value?: string } })?.attributes?.value ??
        String(loiEvent.userId as unknown as string),
      incidentsWithRadius,
    );

    const queueItems = transitions
      .filter(t => t.shouldNotify && Boolean(t.notificationType))
      .map(t => ({
        userId:
          (loiEvent.userId as unknown as { attributes?: { value?: string } })?.attributes?.value ??
          String(loiEvent.userId as unknown as string),
        incidentId: t.incidentId,
        notificationType: t.notificationType!,
      }));
    if (queueItems.length > 0) {
      await notificationQueueService.enqueueTransitions(queueItems);
    }
  }
}
