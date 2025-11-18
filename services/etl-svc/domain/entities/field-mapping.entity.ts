import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface FieldMappingAttributes {
  integrationProfileId: UUID;
  sourcePath: string;
  destinationPath: string;
}

export class FieldMapping extends Entity<FieldMappingAttributes> {
  static create(attributes: FieldMappingAttributes, entityMetadata: EntityMetadata): FieldMapping {
    return new FieldMapping(attributes, entityMetadata);
  }

  updateSourcePath(sourcePath: string, userId: UUID): void {
    this.attributes.sourcePath = sourcePath;
    this.touch(userId);
  }

  updateDestinationPath(destinationPath: string, userId: UUID): void {
    this.attributes.destinationPath = destinationPath;
    this.touch(userId);
  }

  updatePaths(sourcePath: string, destinationPath: string, userId: UUID): void {
    this.attributes.sourcePath = sourcePath;
    this.attributes.destinationPath = destinationPath;
    this.touch(userId);
  }
}
