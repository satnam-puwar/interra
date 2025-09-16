import type { UUID } from '@intterra/shared-domain/value-objects';

export interface NotificationTriggerAttributes {
  id: UUID;
  name: string;
}

export class NotificationTrigger {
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
  rename(newName: string): NotificationTrigger {
    return new NotificationTrigger(this._id, newName);
  }

  static create(id: UUID, name: string): NotificationTrigger {
    return new NotificationTrigger(id, name);
  }
}
