import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Entity } from './entity';
import { UUID } from '../value-objects/uuid';

// Test entity implementation
interface TestAttributes {
  name: string;
  isActive: boolean;
}

class TestEntity extends Entity<TestAttributes> {
  public updateName(newName: string, actorId: UUID): void {
    this.attributes.name = newName;
    this.touch(actorId);
  }

  public toggleStatus(actorId: UUID): void {
    this.attributes.isActive = !this.attributes.isActive;
    this.touch(actorId);
  }

  public updateWithCustomTime(newName: string, actorId: UUID, timestamp: Date): void {
    this.attributes.name = newName;
    this.touch(actorId, timestamp);
  }
}

describe('Entity touch helper', () => {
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
    const createdBy = new UUID();
    const updatedBy = new UUID();
    const actorId = new UUID();

    const entity = new TestEntity(
      { name: 'Initial Name', isActive: true },
      {
        createdBy,
        updatedBy,
        createdAt: initialTime,
        updatedAt: initialTime,
      },
    );

    // Verify initial state
    expect(entity.updatedAt).toEqual(initialTime);
    expect(entity.updatedBy).toEqual(updatedBy);

    // Call mutator method that should trigger touch
    entity.updateName('New Name', actorId);

    // Verify metadata was updated
    expect(entity.updatedAt).toEqual(mockDate);
    expect(entity.updatedBy).toEqual(actorId);
    expect(entity.attributes.name).toBe('New Name');
  });

  it('should update metadata on multiple state changes', () => {
    const initialTime = new Date('2024-01-01T00:00:00.000Z');
    const createdBy = new UUID();
    const updatedBy = new UUID();
    const actorId1 = new UUID();
    const actorId2 = new UUID();

    const entity = new TestEntity(
      { name: 'Initial Name', isActive: true },
      {
        createdBy,
        updatedBy,
        createdAt: initialTime,
        updatedAt: initialTime,
      },
    );

    // First change
    entity.updateName('First Update', actorId1);
    expect(entity.updatedBy).toEqual(actorId1);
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

    entity.toggleStatus(actorId2);
    expect(entity.updatedBy).toEqual(actorId2);
    expect(entity.updatedAt).toEqual(secondTime);
    expect(entity.attributes.isActive).toBe(false);
  });

  it('should allow custom timestamp when provided', () => {
    const initialTime = new Date('2024-01-01T00:00:00.000Z');
    const customTime = new Date('2024-08-06T14:30:00.000Z');
    const createdBy = new UUID();
    const updatedBy = new UUID();
    const actorId = new UUID();

    const entity = new TestEntity(
      { name: 'Initial Name', isActive: true },
      {
        createdBy,
        updatedBy,
        createdAt: initialTime,
        updatedAt: initialTime,
      },
    );

    // Update with custom timestamp
    entity.updateWithCustomTime('Custom Time Update', actorId, customTime);

    expect(entity.updatedAt).toEqual(customTime);
    expect(entity.updatedBy).toEqual(actorId);
    expect(entity.attributes.name).toBe('Custom Time Update');
  });

  it('should not affect createdAt or createdBy fields', () => {
    const initialTime = new Date('2024-01-01T00:00:00.000Z');
    const createdBy = new UUID();
    const updatedBy = new UUID();
    const actorId = new UUID();

    const entity = new TestEntity(
      { name: 'Initial Name', isActive: true },
      {
        createdBy,
        updatedBy,
        createdAt: initialTime,
        updatedAt: initialTime,
      },
    );

    const originalCreatedAt = entity.createdAt;
    const originalCreatedBy = entity.createdBy;

    // Perform update
    entity.updateName('Updated Name', actorId);

    // Verify creation metadata is unchanged
    expect(entity.createdAt).toEqual(originalCreatedAt);
    expect(entity.createdBy).toEqual(originalCreatedBy);

    // Verify update metadata is changed
    expect(entity.updatedAt).not.toEqual(initialTime);
    expect(entity.updatedBy).toEqual(actorId);
  });

  it('should mark entity as deleted when delete method is called', () => {
    const initialTime = new Date('2024-01-01T00:00:00.000Z');
    const createdBy = new UUID();
    const updatedBy = new UUID();
    const actorId = new UUID();

    const entity = new TestEntity(
      { name: 'Test Entity', isActive: true },
      {
        createdBy,
        updatedBy,
        createdAt: initialTime,
        updatedAt: initialTime,
      },
    );

    // Verify initial state
    expect(entity.isDeleted).toBe(false);
    expect(entity.updatedAt).toEqual(initialTime);
    expect(entity.updatedBy).toEqual(updatedBy);

    // Delete entity
    entity.delete(actorId);

    // Verify entity is marked as deleted
    expect(entity.isDeleted).toBe(true);

    // Verify metadata was updated via touch method
    expect(entity.updatedAt).toEqual(mockDate);
    expect(entity.updatedBy).toEqual(actorId);

    // Verify creation metadata is unchanged
    expect(entity.createdAt).toEqual(initialTime);
    expect(entity.createdBy).toEqual(createdBy);
  });

  it('should handle delete with custom isDeleted state in constructor', () => {
    const createdBy = new UUID();
    const updatedBy = new UUID();

    // Create entity with isDeleted already set to true
    const entity = new TestEntity(
      { name: 'Already Deleted Entity', isActive: false },
      {
        createdBy,
        updatedBy,
        isDeleted: true,
      },
    );

    expect(entity.isDeleted).toBe(true);

    // Delete again with different actor
    const newActorId = new UUID();
    entity.delete(newActorId);

    // Should still be deleted and metadata should be updated
    expect(entity.isDeleted).toBe(true);
    expect(entity.updatedBy).toEqual(newActorId);
    expect(entity.updatedAt).toEqual(mockDate);
  });
});
