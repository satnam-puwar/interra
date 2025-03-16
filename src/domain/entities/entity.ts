import { UUID } from '../value-objects/uuid';

export abstract class Entity<TAttributes = {}> {
  public readonly id: UUID;
  public readonly attributes: TAttributes;

  constructor(attributes: TAttributes, id?: UUID) {
    this.id = id ?? new UUID();
    this.attributes = attributes;
  }
}
