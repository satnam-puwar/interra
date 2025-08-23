import type { Module } from '@domain/entities';
import type { IModuleService } from '@domain/interfaces/module-service';
import type { IModuleRepo } from '@domain/interfaces/module-repo';

export class ModuleService implements IModuleService {
  constructor(private readonly moduleRepo: IModuleRepo) {}

  async getAllModules(): Promise<Module[]> {
    return await this.moduleRepo.getAllModules();
  }

  async getModuleById(id: string): Promise<Module | null> {
    return await this.moduleRepo.getModuleById(id);
  }
}
