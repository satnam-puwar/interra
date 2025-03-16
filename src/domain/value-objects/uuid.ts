import { v4 as uuidv4, validate as validateUuid } from 'uuid';
import { ValueObject } from './value-object';

interface UUIDProps {
  value: string;
}

export class UUID extends ValueObject<UUIDProps> {
  /**
   * Creates a new UUID instance
   * @param id The UUID string value. If not provided, a new UUID v4 will be generated
   * @throws Error if the provided id is not a valid UUID
   */
  constructor(id?: string) {
    const value = id ?? uuidv4();
    if (!validateUuid(value)) throw new Error(`Invalid UUID: ${value}`);
    super({ value });
  }

  /**
   * Returns the string representation of the UUID
   * @returns The UUID as a string
   */
  public toString(): string {
    return this.attributes.value;
  }
}