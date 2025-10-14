import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface TenantAttributes {
  name: string;
  contactEmail: string;
  contactNumber: string | null;
  address: string | null;
  isActive: boolean;
  isPublic: boolean;
  fusionAuthId: string;
  fusionAuthName: string;
}

export class Tenant extends Entity<TenantAttributes> {
  // Static factory method for creating new tenants
  static create(
    attributes: {
      name: string;
      contactEmail: string;
      contactNumber?: string | null;
      address?: string | null;
      isActive?: boolean;
      fusionAuthId: string;
      fusionAuthName: string;
    },
    createdBy: UUID,
    updatedBy: UUID,
  ): Tenant {
    // Domain validation logic here
    if (!attributes.contactEmail.includes('@')) {
      throw new Error('Invalid contact email format');
    }

    if (attributes.name.trim().length === 0) {
      throw new Error('Tenant name cannot be empty');
    }

    const tenant = new Tenant(
      {
        name: attributes.name.trim(),
        contactEmail: attributes.contactEmail.toLowerCase().trim(),
        contactNumber: attributes.contactNumber != null ? attributes.contactNumber.trim() : null,
        address: attributes.address != null ? attributes.address.trim() : null,
        isActive: attributes.isActive ?? true,
        isPublic: false,
        fusionAuthId: attributes.fusionAuthId,
        fusionAuthName: attributes.fusionAuthName,
      },
      {
        createdBy,
        updatedBy,
      },
    );

    // Initialize metadata for newly created entity
    tenant.touch(updatedBy);
    return tenant;
  }

  activate(actorId: UUID): void {
    this.attributes.isActive = true;
    this.touch(actorId);
  }

  deactivate(actorId: UUID): void {
    this.attributes.isActive = false;
    this.touch(actorId);
  }

  renameTenant(newName: string, actorId: UUID): void {
    this.attributes.name = newName;
    this.touch(actorId);
  }

  updateContactDetails(
    contactEmail: string,
    contactNumber: string | null,
    address: string | null,
    actorId: UUID,
  ): void {
    this.attributes.contactEmail = contactEmail;
    this.attributes.contactNumber = contactNumber;
    this.attributes.address = address;
    this.touch(actorId);
  }

  setPublicStatus(isPublic: boolean, actorId: UUID): void {
    this.attributes.isPublic = isPublic;
    this.touch(actorId);
  }
}
