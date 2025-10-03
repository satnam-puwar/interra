import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface StaffTenantAttributes {
  userId: UUID;
  tenantId: UUID;
  isActive: boolean;
}

export class StaffTenant extends Entity<StaffTenantAttributes> {
  static create(attributes: StaffTenantAttributes, createdBy: UUID, updatedBy: UUID): StaffTenant {
    return new StaffTenant(
      {
        userId: attributes.userId,
        tenantId: attributes.tenantId,
        isActive: attributes.isActive,
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }
}
