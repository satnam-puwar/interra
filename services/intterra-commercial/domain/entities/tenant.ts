import { Entity } from '@intterra/shared-domain/entities';

export interface TenantAttributes {
  tenantName: string;
  contactEmail: string | null;
  address: string | null;
  phoneNumber: string | null;
  defaultRegion: string | null;
  storageLocation: string | null;
  isActive: boolean;
  createdBy: string | null;
}


export class Tenant extends Entity<TenantAttributes> {

  get tenantName(): string {
    return this.attributes.tenantName;
  }

  get contactEmail(): string | null {
    return this.attributes.contactEmail;
  }

  get address(): string | null {
    return this.attributes.address;
  }

  get phoneNumber(): string | null {
    return this.attributes.phoneNumber;
  }

  get defaultRegion(): string | null {
    return this.attributes.defaultRegion;
  }

  get storageLocation(): string | null {
    return this.attributes.storageLocation;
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
    this.attributes.tenantName = newName;
  }

  updateContactDetails(
    contactEmail: string | null,
    phoneNumber: string | null,
    address: string | null
  ): void {
    this.attributes.contactEmail = contactEmail;
    this.attributes.phoneNumber = phoneNumber;
    this.attributes.address = address;
  }

  updateRegionAndStorage(
    defaultRegion: string | null,
    storageLocation: string | null
  ): void {
    this.attributes.defaultRegion = defaultRegion;
    this.attributes.storageLocation = storageLocation;
  }
}
