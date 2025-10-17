export interface UserPerimeterState {
  userId: string;
  incidentId: string;
  isInside: boolean;
  distanceMeters: number | null;
  enteredAt: Date | null;
  lastNotifiedAt: Date | null;
  notificationCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserPerimeterStateRepository {
  getState(userId: string, incidentId: string): Promise<UserPerimeterState | null>;
  upsertState(state: Partial<UserPerimeterState>): Promise<UserPerimeterState>;
  deleteState(userId: string, incidentId: string): Promise<boolean>;
  getActiveStatesForUser(userId: string): Promise<UserPerimeterState[]>;
}
