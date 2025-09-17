import type { UUID } from '@intterra/shared-domain/value-objects';

export interface NotificationMethodAttributes {
  id: UUID;
  name: string;
}

export class NotificationMethod {
  private readonly _id: UUID;
  private readonly _name: string;

  constructor(id: UUID, name: string) {
    this._id = id;
    this._name = name;
  }

  get id(): UUID {
    return this._id;
  }

  get name(): string {
    return this._name;
  }

  // If you want renaming allowed (mutable)
  rename(newName: string): NotificationMethod {
    return new NotificationMethod(this._id, newName);
  }

  static create(id: UUID, name: string): NotificationMethod {
    return new NotificationMethod(id, name);
  }
}
