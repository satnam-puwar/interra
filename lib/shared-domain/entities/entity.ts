import { UUID } from '../value-objects/uuid';

export abstract class Entity<TAttributes = {}> {
  public readonly id: UUID;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;
  protected readonly attributes: TAttributes;

  constructor(attributes: TAttributes, id?: UUID, createdAt?: Date, updatedAt?: Date) {
    this.id = id ?? new UUID();
    this.createdAt = createdAt ?? new Date();
    this.updatedAt = updatedAt ?? new Date();
    this.attributes = attributes;
  }
}
