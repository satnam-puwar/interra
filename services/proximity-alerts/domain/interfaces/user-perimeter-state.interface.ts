import type { UUID } from '@intterra/shared-domain/value-objects';

export interface UserPerimeterState {
  userId: UUID;
  incidentId: UUID;
  isInside: boolean;
  distanceMeters: number | null;
  enteredAt: Date | null;
  lastNotifiedAt: Date | null;
  notificationCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserPerimeterStateRepository {
  getState(userId: UUID, incidentId: UUID): Promise<UserPerimeterState | null>;
  upsertState(state: Partial<UserPerimeterState>): Promise<UserPerimeterState>;
  deleteState(userId: UUID, incidentId: UUID): Promise<boolean>;
  getActiveStatesForUser(userId: UUID): Promise<UserPerimeterState[]>;
}
