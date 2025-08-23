import type { Module } from '@domain/entities';

export interface IModuleRepo {
  getAllModules(): Promise<Module[]>;
  getModuleById(id: string): Promise<Module | null>;
}
