import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface RoleAttributes {
  name: string;
  description: string | null;
  moduleId: UUID;
  isActive: boolean;
}

export class Role extends Entity<RoleAttributes> {
  static create(
    attributes: {
      name: string;
      description?: string | null;
      moduleId: UUID;
      isActive?: boolean;
    },
    createdBy: UUID,
    updatedBy: UUID,
  ): Role {
    if (attributes.name.trim().length === 0) {
      throw new Error('Role name cannot be empty');
    }

    return new Role(
      {
        name: attributes.name.trim(),
        description: attributes.description ?? null,
        moduleId: attributes.moduleId,
        isActive: attributes.isActive ?? true,
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }
}
