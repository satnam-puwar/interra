import type { County } from '@domain/entities';

export interface CountyDTO {
  id: string;
  attributes: {
    stateId: string;
    fipsCounty: string;
    fipsCode: string;
    name: string;
  };
}

export function transformCountyToDTO(county: County): CountyDTO {
  return {
    id: county.id.attributes.value,
    attributes: {
      stateId: county.attributes.stateId.attributes.value,
      fipsCounty: county.attributes.fipsCounty,
      fipsCode: county.attributes.fipsCode,
      name: county.attributes.name,
    },
  };
}
