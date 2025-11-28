import { ValueObject, type ValueObjectAttributes } from './value-object';
import type { UUID } from './uuid';

export interface AddressAttributes extends ValueObjectAttributes {
  address1?: string | undefined;
  address2?: string | undefined;
  city?: string | undefined;
  state?: UUID | undefined; // State as UUID value object
  postalCode?: string | undefined;
  country?: UUID | undefined; // Country as UUID value object
}

export type AddressInput = {
  address1?: string;
  address2?: string;
  city?: string;
  state?: UUID;
  postalCode?: string;
  country?: UUID;
};

/**
 * Address value object aggregating station address components.
 * Performs minimal normalization (trim) and wraps state/country in UUIDs when provided as strings.
 */
export class Address extends ValueObject<AddressAttributes> {
  constructor(input: AddressInput) {
    const cleaned = (v?: string | null): string | undefined => {
      if (v === null || v === undefined) return undefined;
      const t = v.toString().trim();
      return t.length === 0 ? undefined : t;
    };

    super({
      address1: cleaned(input.address1),
      address2: cleaned(input.address2),
      city: cleaned(input.city),
      postalCode: cleaned(input.postalCode),
      state: input.state,
      country: input.country,
    });
  }
}
