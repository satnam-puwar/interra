import { BadValueError } from '@intterra/errors';
import { UUID } from '../value-objects/uuid';

export interface EntityMetadata {
  id?: UUID;
  createdAt?: Date;
  updatedAt?: Date;
  createdBy: UUID;
  updatedBy: UUID;
  isDeleted?: boolean;
}

export abstract class Entity<TAttributes = {}> {
  public readonly id: UUID;
  public readonly createdAt: Date;
  public updatedAt: Date;
  public readonly createdBy: UUID;
  public updatedBy: UUID;
  public isDeleted: boolean;
  public readonly attributes: TAttributes;

  constructor(attributes: TAttributes, metadata: EntityMetadata) {
    this.id = metadata.id ?? new UUID();
    this.createdAt = metadata.createdAt ?? new Date();
    this.updatedAt = metadata.updatedAt ?? new Date();

    if (metadata.createdBy == null) {
      throw new BadValueError('createdBy is required in EntityMetadata');
    }
    this.createdBy = metadata.createdBy;

    if (metadata.updatedBy == null) {
      throw new BadValueError('updatedBy is required in EntityMetadata');
    }
    this.updatedBy = metadata.updatedBy;
    this.isDeleted = metadata.isDeleted ?? false;
    this.attributes = attributes;
  }

  /**
   * Protected helper to update entity metadata on state changes.
   * Should be called as the last step of any state-changing method.
   *
   * @param actorId - The UUID of the user/actor making the change
   * @param when - Optional timestamp, defaults to current time
   */
  protected touch(actorId: UUID, when?: Date): void {
    this.updatedBy = actorId;
    this.updatedAt = when ?? new Date();
  }

  public delete(actorId: UUID): void {
    this.isDeleted = true;
    this.touch(actorId);
  }
}
