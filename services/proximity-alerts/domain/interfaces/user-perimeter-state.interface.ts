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
  upsertState(state: UpsertUserPerimeterStatePayload): Promise<UserPerimeterState>;
  deleteState(userId: UUID, incidentId: UUID): Promise<boolean>;
  getActiveStatesForUser(userId: UUID): Promise<UserPerimeterState[]>;
}

export interface UpsertUserPerimeterStatePayload {
  userId: UUID;
  incidentId: UUID;
  isInside: boolean;
  distanceMeters: number | null;
  // When provided, sets entered_at; otherwise preserves existing value
  enteredAt: Date | null;
  // If true, atomically bumps notification_count and sets last_notified_at to `now`
  bumpNotification: boolean;
  // Timestamp used for updated_at and optional last_notified_at
  now: Date;
  // Optional explicit overrides (take precedence over bumpNotification logic)
  lastNotifiedAt?: Date | null;
  notificationCount?: number | null;
}
