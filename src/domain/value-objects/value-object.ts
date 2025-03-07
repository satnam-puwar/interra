interface ValueObjectProps {
  [index: string]: any;
}

export abstract class ValueObject<T extends ValueObjectProps> {
  public readonly props: T;

  constructor(props: T) {
    this.props = Object.freeze(props);
  }

  // TODO: have not validated this. Wrote it quickly just to have an example
  public equals(vo?: ValueObject<T>): boolean {
    if (vo === null || vo === undefined) {
      return false;
    }
    if (vo.props === undefined) {
      return false;
    }

    // Implement shallow equality check
    for (const key in this.props) {
      if (this.props[key] !== vo.props[key]) {
        return false;
      }
    }

    for (const key in vo.props) {
      if (!(key in this.props)) {
        return false;
      }
    }

    return true;
  }
}