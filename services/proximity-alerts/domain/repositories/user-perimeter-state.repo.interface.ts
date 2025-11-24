import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  UpsertUserPerimeterStatePayload,
  UserPerimeterState,
} from '@domain/interfaces/user-perimeter-state.interface';

export interface IUserPerimeterStateRepository {
  getState(userId: UUID, incidentId: UUID): Promise<UserPerimeterState | null>;
  upsertState(state: UpsertUserPerimeterStatePayload): Promise<UserPerimeterState>;
  deleteState(userId: UUID, incidentId: UUID): Promise<boolean>;
  getActiveStatesForUser(userId: UUID): Promise<UserPerimeterState[]>;
}
