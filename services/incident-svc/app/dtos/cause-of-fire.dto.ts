import type { CauseOfFireListResponse } from '@domain/interfaces';

export interface SerializeCauseOfFireListResponse {
  causeOfFires: {
    id: string;
    value: string;
    description: string | null;
    active: boolean;
  }[];
}

export function serializeCauseOfFireListResponseDTO(
  response: CauseOfFireListResponse,
): SerializeCauseOfFireListResponse {
  return {
    causeOfFires: response.causeOfFires.map(causeOfFire => ({
      id: causeOfFire.id.attributes.value,
      value: causeOfFire.value,
      description: causeOfFire.description,
      active: causeOfFire.active,
    })),
  };
}
