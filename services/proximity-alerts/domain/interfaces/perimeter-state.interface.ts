import type { PerimeterTransition } from '@domain/types/events';
import type { Incident } from './index';

export interface IPerimeterStateService {
  checkPerimeterTransition(
    userId: string,
    incidents: Array<{ incident: Incident; distanceMeters: number }>,
  ): Promise<PerimeterTransition[]>;
  updatePerimeterState(
    userId: string,
    incidentId: string,
    isInside: boolean,
    distanceMeters: number,
    isEntry?: boolean,
    didNotify?: boolean,
  ): Promise<void>;
  shouldSendReminder(userId: string, incidentId: string): Promise<boolean>;
}
