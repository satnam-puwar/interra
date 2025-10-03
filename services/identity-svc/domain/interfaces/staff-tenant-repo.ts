import type { StaffTenant } from '@domain/entities';

export interface IStaffTenantRepository {
  save(staffTenant: StaffTenant): Promise<StaffTenant>;
}
