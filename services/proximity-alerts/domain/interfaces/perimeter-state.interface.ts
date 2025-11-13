import type { PerimeterTransition } from '@domain/types/events';
import type { Incident } from './index';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IPerimeterStateService {
  checkPerimeterTransition(
    userId: UUID,
    incidents: Array<{ incident: Incident; distanceMeters: number }>,
  ): Promise<PerimeterTransition[]>;
  updatePerimeterState(
    userId: UUID,
    incidentId: UUID,
    isInside: boolean,
    distanceMeters: number,
    isEntry?: boolean,
    didNotify?: boolean,
  ): Promise<void>;
  shouldSendReminder(userId: UUID, incidentId: UUID): Promise<boolean>;
}
