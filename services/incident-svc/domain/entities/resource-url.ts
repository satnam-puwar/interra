import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export interface ResourceUrlAttributes {
  incidentId: UUID;
  name: string;
  link: string;
}

export class ResourceUrl extends Entity<ResourceUrlAttributes> {
  static create(
    attributes: ResourceUrlAttributes,
    createdBy: UUID,
    updatedBy: UUID,
  ): ResourceUrl {
    if (attributes.name.trim().length === 0) {
      throw new BadValueError('Resource URL name cannot be empty');
    }

    if (attributes.link.trim().length === 0) {
      throw new BadValueError('Resource URL link cannot be empty');
    }

    return new ResourceUrl(
      {
        incidentId: attributes.incidentId,
        name: attributes.name.trim(),
        link: attributes.link.trim(),
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }

  get incidentId(): UUID {
    return this.attributes.incidentId;
  }

  get name(): string {
    return this.attributes.name;
  }

  get link(): string {
    return this.attributes.link;
  }

  updateName(newName: string, actorId: UUID): void {
    if (newName.trim().length === 0) {
      throw new BadValueError('Resource URL name cannot be empty');
    }
    this.attributes.name = newName.trim();
    this.touch(actorId);
  }

  updateLink(newLink: string, actorId: UUID): void {
    if (newLink.trim().length === 0) {
      throw new BadValueError('Resource URL link cannot be empty');
    }
    this.attributes.link = newLink.trim();
    this.touch(actorId);
  }
}
