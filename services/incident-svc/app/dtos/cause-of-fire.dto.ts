import type { CauseOfFire } from '@domain/entities';

export interface CauseOfFireDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    value: string;
    description?: string | undefined;
    active: boolean;
  };
}

export function transformCauseOfFireToDTO(causeOfFire: CauseOfFire): CauseOfFireDTO {
  return {
    id: causeOfFire.id.attributes.value,
    createdAt: causeOfFire.createdAt.toISOString(),
    updatedAt: causeOfFire.updatedAt.toISOString(),
    createdBy: causeOfFire.createdBy.attributes.value,
    updatedBy: causeOfFire.updatedBy.attributes.value,
    attributes: {
      tenantId: causeOfFire.attributes.tenantId.attributes.value,
      value: causeOfFire.attributes.value,
      description: causeOfFire.attributes.description,
      active: causeOfFire.attributes.active,
    },
  };
}
