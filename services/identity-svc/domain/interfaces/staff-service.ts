import type { User } from '@domain/entities/user';
import type { CreateStaffPayload } from './staff-repo';
import type { Principal } from '@intterra/authz';

export interface IStaffService {
  createStaff(payload: CreateStaffPayload, principal: Principal): Promise<User>;
}
