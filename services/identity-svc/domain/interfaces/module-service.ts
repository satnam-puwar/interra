import type { Module } from '@domain/entities';

export interface IModuleService {
  getAllModules(): Promise<Module[]>;
  getModuleById(id: string): Promise<Module | null>;
}
