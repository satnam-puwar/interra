import type { ResourceUrl } from '@domain/entities';

export interface ResourceUrlDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    incidentId: string;
    name: string;
    link: string;
  };
}

export function transformResourceUrlToDTO(resourceUrl: ResourceUrl): ResourceUrlDTO {
  return {
    id: resourceUrl.id.attributes.value,
    createdAt: resourceUrl.createdAt.toISOString(),
    updatedAt: resourceUrl.updatedAt.toISOString(),
    createdBy: resourceUrl.createdBy.attributes.value,
    updatedBy: resourceUrl.updatedBy.attributes.value,
    attributes: {
      incidentId: resourceUrl.attributes.incidentId.attributes.value,
      name: resourceUrl.attributes.name,
      link: resourceUrl.attributes.link,
    },
  };
}
