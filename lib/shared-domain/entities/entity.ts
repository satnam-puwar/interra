import { UUID } from '../value-objects/uuid';

export abstract class Entity<TAttributes = {}> {
  public readonly id: UUID;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;
  public readonly createdBy?: string | undefined;
  public readonly attributes: TAttributes;

  constructor(attributes: TAttributes, id?: UUID, createdAt?: Date, updatedAt?: Date, createdBy?: string) {
    this.id = id ?? new UUID();
    this.createdAt = createdAt ?? new Date();
    this.updatedAt = updatedAt ?? new Date();
    this.createdBy = createdBy;
    this.attributes = attributes;
  }
}
