import type { User } from '@domain/entities/user';
import type { CreateStaffPayload } from './staff-repo';

export interface IStaffService {
  createStaff(payload: CreateStaffPayload): Promise<User>;
}
