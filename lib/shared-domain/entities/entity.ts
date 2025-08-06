import { UUID } from '../value-objects/uuid';

export interface EntityMetadata {
  id?: UUID;
  createdAt?: Date;
  updatedAt?: Date;
  createdBy: UUID;
  updatedBy: UUID;
}

export abstract class Entity<TAttributes = {}> {
  public readonly id: UUID;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;
  public readonly createdBy: UUID;
  public readonly updatedBy: UUID;
  public readonly attributes: TAttributes;

  constructor(attributes: TAttributes, metadata: EntityMetadata) {
    this.id = metadata.id ?? new UUID();
    this.createdAt = metadata.createdAt ?? new Date();
    this.updatedAt = metadata.updatedAt ?? new Date();
    this.createdBy = metadata.createdBy;
    this.updatedBy = metadata.updatedBy;
    this.attributes = attributes;
  }
}
