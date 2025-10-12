import type { CountyListResponse } from '@domain/interfaces';

export interface SerializeCountyListResponse {
  counties: {
    id: string;
    stateId: string;
    fipsCounty: string;
    fipsCode: string;
    name: string;
  }[];
}

export function serializeCountyListResponseDTO(
  response: CountyListResponse,
): SerializeCountyListResponse {
  return {
    counties: response.counties.map(county => ({
      id: county.id.attributes.value,
      stateId: county.stateId.attributes.value,
      fipsCounty: county.fipsCounty,
      fipsCode: county.fipsCode,
      name: county.name,
    })),
  };
}
