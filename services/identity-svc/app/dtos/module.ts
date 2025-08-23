import type { Module } from '@domain/entities';

export interface ModuleDTO {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string | null;
  attributes: {
    name: string;
    description: string | null;
    isActive: boolean;
  };
}

export function transformModuleToDTO(module: Module): ModuleDTO {
  return {
    id: module.id.attributes.value,
    createdAt: module.createdAt,
    updatedAt: module.updatedAt,
    createdBy: module.createdBy.attributes.value,
    updatedBy: module.updatedBy.attributes.value,
    attributes: {
      name: module.attributes.name,
      description: module.attributes.description ?? null,
      isActive: module.attributes.isActive,
    },
  };
}
