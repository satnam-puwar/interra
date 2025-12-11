import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

// Domain-level projection of role information for groups
export interface RoleInfo {
  id: UUID;
  name: string;
  description: string | null;
}

export interface GroupAttributes {
  name: string;
  description?: string | null;
  tenantId: UUID;
  isActive: boolean;
  roles?: RoleInfo[];
}

export class Group extends Entity<GroupAttributes> {
  static create(
    attributes: {
      name: string;
      description?: string | null;
      tenantId: UUID;
      isActive?: boolean;
      roles?: RoleInfo[];
    },
    createdBy: UUID,
    updatedBy: UUID,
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
        roles: attributes.roles ?? [],
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }

  activate(actorId: UUID): void {
    this.attributes.isActive = true;
    this.touch(actorId);
  }

  deactivate(actorId: UUID): void {
    this.attributes.isActive = false;
    this.touch(actorId);
  }

  renameGroup(newName: string, actorId: UUID): void {
    this.attributes.name = newName;
    this.touch(actorId);
  }

  updateDescription(description: string | null, actorId: UUID): void {
    this.attributes.description = description;
    this.touch(actorId);
  }

  assignRoles(roles: RoleInfo[], actorId: UUID): void {
    this.attributes.roles = roles;
    this.touch(actorId);
  }

  getRoles(): RoleInfo[] {
    return this.attributes.roles ?? [];
  }
}
