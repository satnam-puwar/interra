import { Entity } from '@intterra/shared-domain/entities';

export interface TenantAttributes {
  name: string;
  contactEmail: string | null;
  contactNumber: string | null;
  address: string | null;
  isActive: boolean;
  createdBy: string | null;
}


export class Tenant extends Entity<TenantAttributes> {

  get name(): string {
    return this.attributes.name;
  }

  get contactEmail(): string | null {
    return this.attributes.contactEmail;
  }

  get address(): string | null {
    return this.attributes.address;
  }

  get contactNumber(): string | null {
    return this.attributes.contactNumber;
  }

  get isActive(): boolean {
    return this.attributes.isActive;
  }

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
    contactEmail: string | null,
    phoneNumber: string | null,
    address: string | null
  ): void {
    this.attributes.contactEmail = contactEmail;
    this.attributes.contactNumber = phoneNumber;
    this.attributes.address = address;
  }
}
