import type { Module } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IModuleRepo {
  getAllModules(): Promise<Module[]>;
  getModuleById(id: UUID): Promise<Module | null>;
}
