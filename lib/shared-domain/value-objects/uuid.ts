import { v4 as uuidv4, validate as validateUuid } from 'uuid';
import type { ValueObjectAttributes } from './value-object';
import { ValueObject } from './value-object';
import { BadValueError } from '../../errors';

interface UUIDProps extends ValueObjectAttributes {
  value: string;
}

export class UUID extends ValueObject<UUIDProps> {
  /**
   * Creates a new UUID instance
   * @param id The UUID string value. If not provided, a new UUID v4 will be generated
   * @throws BadValueError if the provided id is not a valid UUID
   */
  constructor(id?: string) {
    const value = id ?? uuidv4();
    const isValid: boolean = validateUuid(value) === true;
    if (!isValid) throw new BadValueError(`Invalid UUID: ${value}`);
    super({ value });
  }
}
