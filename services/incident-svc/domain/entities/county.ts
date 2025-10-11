import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CountyAttributes {
  id: UUID;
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
  constructor(public readonly attributes: CountyAttributes) {}

  get id(): UUID {
    return this.attributes.id;
  }

  get stateId(): UUID {
    return this.attributes.stateId;
  }

  get fipsCounty(): string {
    return this.attributes.fipsCounty;
  }

  get fipsCode(): string {
    return this.attributes.fipsCode;
  }

  get name(): string {
    return this.attributes.name;
  }
}
