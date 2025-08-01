import { Entity } from '@intterra/shared-domain/entities';

export interface TenantAttributes {
  name: string;
  contactEmail: string;
  contactNumber: string | null;
  address: string | null;
  isActive: boolean;
}


export class Tenant extends Entity<TenantAttributes> {
  activate(): void {
    this.attributes.isActive = true;
  }

  deactivate(): void {
    this.attributes.isActive = false;
  }

  renameTenant(newName: string): void {
    this.attributes.name = newName;
  }

  updateContactDetails(
    contactEmail: string,
    contactNumber: string | null,
    address: string | null
  ): void {
    this.attributes.contactEmail = contactEmail;
    this.attributes.contactNumber = contactNumber;
    this.attributes.address = address;
  }
}
