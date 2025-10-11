import type { StaffTenant } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IStaffTenantRepository {
  save(staffTenant: StaffTenant): Promise<StaffTenant>;
  getAllTenantsAndUpdateStaffTenantTable(
    userId: UUID,
    tenantIdsToKeep: UUID[],
    defaultTenantId: string,
    assignAll: boolean,
  ): Promise<string[]>;
}
