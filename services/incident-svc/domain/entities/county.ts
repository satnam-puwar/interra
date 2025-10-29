import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CountyAttributes {
  stateId: UUID;
  fipsCounty: string;
  fipsCode: string;
  name: string;
}

/**
 * County represents a lookup/reference entity for US counties.
 * This is a read-only entity loaded from the database.
 * It does not extend Entity as it doesn't have audit fields (createdBy, updatedBy, etc.)
 */
export class County {
  constructor(
    public readonly id: UUID,
    public readonly attributes: CountyAttributes,
  ) {}
}
