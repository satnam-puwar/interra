import { Entity } from '@intterra/shared-domain/entities';

export interface ModuleAttributes {
  name: string;
  description?: string | null;
  isActive: boolean;
}

export class Module extends Entity<ModuleAttributes> {
  get name(): string {
    return this.attributes.name;
  }

  get isActive(): boolean {
    return this.attributes.isActive;
  }
}
