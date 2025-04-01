import { describe, it, expect } from 'vitest';
import { ValueObject } from './value-object';

// Concrete implementation of ValueObject for testing
class TestValueObject extends ValueObject<{ name: string; value: number }> {
  get name(): string {
    return this.attributes.name;
  }

  get value(): number {
    return this.attributes.value;
  }
}

describe('ValueObject', () => {
  describe('constructor', () => {
    it('should create a value object with the provided attributes', () => {
      const props = { name: 'test', value: 123 };
      const vo = new TestValueObject(props);
      expect(vo.attributes).toEqual(props);
      expect(vo.name).toBe('test');
      expect(vo.value).toBe(123);
    });

    it('should freeze the attributes object', () => {
      const vo = new TestValueObject({ name: 'test', value: 123 });
      expect(Object.isFrozen(vo.attributes)).toBe(true);
    });

    it('should not allow modification of attributes', () => {
      const vo = new TestValueObject({ name: 'test', value: 123 });
      expect(() => {
        vo.attributes.name = 'modified';
      }).toThrow(TypeError);
    });
  });

  describe('equals', () => {
    it('should return true when comparing the same instance', () => {
      const vo = new TestValueObject({ name: 'test', value: 123 });
      expect(vo.equals(vo)).toBe(true);
    });

    it('should return true when comparing instances with identical properties', () => {
      const vo1 = new TestValueObject({ name: 'test', value: 123 });
      const vo2 = new TestValueObject({ name: 'test', value: 123 });
      expect(vo1.equals(vo2)).toBe(true);
    });

    it('should return false when comparing with null', () => {
      const vo = new TestValueObject({ name: 'test', value: 123 });
      expect(vo.equals(null as any)).toBe(false);
    });

    it('should return false when comparing with undefined', () => {
      const vo = new TestValueObject({ name: 'test', value: 123 });
      expect(vo.equals(undefined as any)).toBe(false);
    });

    it('should return false when objects have different property values', () => {
      const vo1 = new TestValueObject({ name: 'test', value: 123 });
      const vo2 = new TestValueObject({ name: 'different', value: 123 });
      const vo3 = new TestValueObject({ name: 'test', value: 456 });

      expect(vo1.equals(vo2)).toBe(false);
      expect(vo1.equals(vo3)).toBe(false);
    });

    it('should handle nested object properties correctly', () => {
      // Create concrete implementation for complex objects
      class ComplexValueObject extends ValueObject<{
        data: { nested: { value: number } }
      }> { }

      const vo1 = new ComplexValueObject({ data: { nested: { value: 42 } } });
      const vo2 = new ComplexValueObject({ data: { nested: { value: 42 } } });
      const vo3 = new ComplexValueObject({ data: { nested: { value: 100 } } });

      expect(vo1.equals(vo2)).toBe(true);
      expect(vo1.equals(vo3)).toBe(false);
    });

    it('should handle arrays correctly', () => {
      class ArrayValueObject extends ValueObject<{ items: number[] }> { }

      const vo1 = new ArrayValueObject({ items: [1, 2, 3] });
      const vo2 = new ArrayValueObject({ items: [1, 2, 3] });
      const vo3 = new ArrayValueObject({ items: [3, 2, 1] });

      expect(vo1.equals(vo2)).toBe(true);
      expect(vo1.equals(vo3)).toBe(false);
    });

    it('should return false when objects have different property keys', () => {
      // Create concrete implementation that extends the base interface
      class ExtendedValueObject extends ValueObject<{
        name: string;
        value: number;
        extra?: string
      }> { }

      const vo1 = new ExtendedValueObject({ name: 'test', value: 123 });
      const vo2 = new ExtendedValueObject({ name: 'test', value: 123, extra: 'data' });

      expect(vo1.equals(vo2)).toBe(false);
    });

    it('should return false when objects have same number of properties but different keys', () => {
      // Objects with same number of properties but different key names
      class ObjectA extends ValueObject<{ prop1: string; prop2: number }> { }
      class ObjectB extends ValueObject<{ prop1: string; differentProp: number }> { }

      const vo1 = new ObjectA({ prop1: 'test', prop2: 123 });
      const vo2 = new ObjectB({ prop1: 'test', differentProp: 123 }) as any;

      expect(vo1.equals(vo2)).toBe(false);
    });
  });
});
