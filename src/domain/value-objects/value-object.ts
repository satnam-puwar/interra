interface ValueObjectAttributes {
  [index: string]: any;
}

export abstract class ValueObject<T extends ValueObjectAttributes> {
  public readonly attributes: T;

  constructor(props: T) {
    this.attributes = Object.freeze(props);
  }

  // TODO: have not validated this. Wrote it quickly just to have an example
  public equals(vo?: ValueObject<T>): boolean {
    if (vo === null || vo === undefined) {
      return false;
    }
    if (vo.attributes === undefined) {
      return false;
    }

    // Implement shallow equality check
    for (const key in this.attributes) {
      if (this.attributes[key] !== vo.attributes[key]) {
        return false;
      }
    }

    for (const key in vo.attributes) {
      if (!(key in this.attributes)) {
        return false;
      }
    }

    return true;
  }
}