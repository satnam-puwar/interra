import type {
  IntterraUser,
} from '@domain/entities';

export interface CreateUserPayload {
  fusionAuthUserId: string;
  primaryTenantId: string;
  email: string;
  firstName: string;
  lastName: string;
  userType: string;
  title?: string | null;
  agency?: string | null;
  primaryPhone?: string | null;
  secondaryPhone?: string | null;
  skills?: string | null;
  communicationPreferences?: {
    emailEnabled: boolean;
    smsEnabled: boolean;
    inAppEnabled: boolean;
  };
}

export type UpdateUserPayload = Partial<Omit<IntterraUser, 'userId'>>

export interface IIntterraUserService {
  createUser(payload: CreateUserPayload): Promise<IntterraUser>;

  getUserById(userId: string): Promise<IntterraUser | null>;

  getUserByEmail(email: string): Promise<IntterraUser | null>;

  updateUserById(userId: string, updates: UpdateUserPayload): Promise<IntterraUser>;

  activateUser(userId: string): Promise<IntterraUser>;

  deactivateUser(userId: string): Promise<IntterraUser>;
}
