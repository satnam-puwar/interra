import { Entity } from "@intterra/shared-domain/entities";
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface GroupAttributes {
  name: string;
  description?: string | null;
  tenantId: UUID;
  isActive: boolean;
}

export class Group extends Entity<GroupAttributes> {
  static create(
    attributes: {
      name: string;
      description?: string | null;
      tenantId: UUID;
      isActive?: boolean;
    },
    createdBy: UUID,
    updatedBy: UUID
  ): Group {
    if (attributes.name.trim().length === 0) {
      throw new Error('Group name cannot be empty');
    }

    return new Group(
      {
        name: attributes.name.trim(),
        description: attributes.description ?? null,
        tenantId: attributes.tenantId,
        isActive: attributes.isActive ?? true,
      },
      {
        createdBy,
        updatedBy
      }
    );
  }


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