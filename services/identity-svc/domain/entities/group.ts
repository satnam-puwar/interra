import { Entity } from "@intterra/shared-domain/entities";
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface GroupAttributes {
  name: string;
  description?: string | null;
  tenantId: UUID;
  isActive: boolean;
}

export class Group extends Entity<GroupAttributes> {
  activate(): void {
    this.attributes.isActive = true;
  }

  deactivate(): void {
    this.attributes.isActive = false;
  }

  renameGroup(newName: string): void {
    this.attributes.name = newName;
  }

  updateDescription(description: string | null): void {
    this.attributes.description = description;
  }
}