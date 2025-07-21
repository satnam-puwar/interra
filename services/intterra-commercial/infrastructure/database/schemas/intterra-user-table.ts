import type { Generated } from 'kysely';
import type { UserTypeEnum } from './types';
import type { EntityTable } from './entity-table';

export interface IntterraUserTable extends EntityTable {
  userId: Generated<string>;
  fusionAuthUserId: string;
  primaryTenantId: string;
  email: string;
  firstName: string;
  lastName: string
  userType: UserTypeEnum;
  title: string | null;
  agency: string | null;
  primaryPhone: string | null;
  secondaryPhone: string | null;
  skills: string | null;
  active: Generated<boolean>;
  isGuest: Generated<boolean>;
  guestExpiry: Date | null;
  communicationPreferences: Generated<{
    emailEnabled: boolean;
    smsEnabled: boolean;
    inAppEnabled: boolean;
  }>;
}