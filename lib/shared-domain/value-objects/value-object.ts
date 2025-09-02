export type ValueObjectAttributes = Record<string, unknown>;

export abstract class ValueObject<T extends ValueObjectAttributes> {
  public readonly attributes: T;

  constructor(props: T) {
    this.attributes = Object.freeze(props);
  }

  // TODO: have not validated this. Wrote it quickly just to have an example
  public equals(vo?: ValueObject<T>): boolean {
    if (vo === null || vo === undefined) return false;
    // Check if same instance
    if (this === vo) return true;

    const thisKeys = Object.keys(this.attributes);
    const voKeys = Object.keys(vo.attributes);

    // Quick length check before comparing properties
    if (thisKeys.length !== voKeys.length) return false;

    // Compare all attribute values
    return thisKeys.every(key => {
      if (!Object.prototype.hasOwnProperty.call(vo.attributes, key)) return false;

      const thisVal = this.attributes[key];
      const voVal = vo.attributes[key];

      if (thisVal === voVal) return true;

      return JSON.stringify(thisVal) === JSON.stringify(voVal);
    });
  }
}
