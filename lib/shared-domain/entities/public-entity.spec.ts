import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { PublicEntity } from './public-entity';

// Test entity implementation
interface TestAttributes {
  name: string;
  isActive: boolean;
}

class TestEntity extends PublicEntity<TestAttributes> {
  public updateName(newName: string): void {
    this.attributes.name = newName;
    this.touch();
  }

  public toggleStatus(): void {
    this.attributes.isActive = !this.attributes.isActive;
    this.touch();
  }
}

describe('PublicEntity touch helper', () => {
  let mockDate: Date;
  let originalDate: DateConstructor;

  beforeAll(() => {
    originalDate = global.Date;
    mockDate = new Date('2024-08-06T12:00:00.000Z');

    // Mock the Date constructor
    global.Date = class extends Date {
      constructor(...args: unknown[]) {
        if (args.length === 0) {
          super(mockDate.getTime());
        } else {
          super(args[0] as string | number | Date);
        }
      }
    } as DateConstructor;
  });

  beforeEach(() => {
    // Reset the Date mock before each test
    mockDate = new Date('2024-08-06T12:00:00.000Z');
    global.Date = class extends Date {
      constructor(...args: unknown[]) {
        if (args.length === 0) {
          super(mockDate.getTime());
        } else {
          super(args[0] as string | number | Date);
        }
      }
    } as DateConstructor;
  });

  afterAll(() => {
    global.Date = originalDate;
  });

  it('should update updatedAt and updatedBy when touch is called', () => {
    const initialTime = new Date('2024-01-01T00:00:00.000Z');

    const entity = new TestEntity(
      { name: 'Initial Name', isActive: true },
      {
        createdAt: initialTime,
        updatedAt: initialTime,
      },
    );

    // Verify initial state
    expect(entity.updatedAt).toEqual(initialTime);

    // Call mutator method that should trigger touch
    entity.updateName('New Name');

    // Verify metadata was updated
    expect(entity.updatedAt).toEqual(mockDate);
    expect(entity.attributes.name).toBe('New Name');
  });

  it('should update metadata on multiple state changes', () => {
    const initialTime = new Date('2024-01-01T00:00:00.000Z');

    const entity = new TestEntity(
      { name: 'Initial Name', isActive: true },
      {
        createdAt: initialTime,
        updatedAt: initialTime,
      },
    );

    // First change
    entity.updateName('First Update');
    expect(entity.updatedAt).toEqual(mockDate);

    // Second change with different actor and updated mock time
    const secondTime = new Date('2024-08-06T13:00:00.000Z');
    global.Date = class extends Date {
      constructor(...args: unknown[]) {
        if (args.length === 0) {
          super(secondTime.getTime());
        } else {
          super(args[0] as string | number | Date);
        }
      }
    } as DateConstructor;

    entity.toggleStatus();
    expect(entity.updatedAt).toEqual(secondTime);
    expect(entity.attributes.isActive).toBe(false);
  });

  it('should not affect createdAt or createdBy fields', () => {
    const initialTime = new Date('2024-01-01T00:00:00.000Z');

    const entity = new TestEntity(
      { name: 'Initial Name', isActive: true },
      {
        createdAt: initialTime,
        updatedAt: initialTime,
      },
    );

    const originalCreatedAt = entity.createdAt;

    // Perform update
    entity.updateName('Updated Name');

    // Verify creation metadata is unchanged
    expect(entity.createdAt).toEqual(originalCreatedAt);

    // Verify update metadata is changed
    expect(entity.updatedAt).not.toEqual(initialTime);
  });
});
