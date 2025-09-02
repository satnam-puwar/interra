import { UUID } from '../value-objects/uuid';

export interface PublicEntityMetadata {
  id?: UUID;
  createdAt?: Date;
  updatedAt?: Date;
}

export abstract class PublicEntity<TAttributes = {}> {
  public readonly id: UUID;
  public readonly createdAt: Date;
  public updatedAt: Date;
  public readonly attributes: TAttributes;

  constructor(attributes: TAttributes, metadata: PublicEntityMetadata = {}) {
    this.id = metadata.id ?? new UUID();
    this.createdAt = metadata.createdAt ?? new Date();
    this.updatedAt = metadata.updatedAt ?? new Date();
    this.attributes = attributes;
  }

  /**
   * Protected helper to update entity metadata on state changes.
   * Should be called as the last step of any state-changing method.
   *
   * @param actorId - The UUID of the user/actor making the change
   * @param when - Optional timestamp, defaults to current time
   */
  protected touch(when?: Date): void {
    this.updatedAt = when ?? new Date();
  }
}
