import { User } from '@domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { UserAttributes } from '@domain/entities';

export function createMockUser(overrides: Partial<UserAttributes> = {}): User {
  const defaultAttributes: UserAttributes = {
    providerId: 'test-provider-123',
    password: 'hashedpassword123',
    email: 'test@example.com',
    firstName: 'John',
    lastName: 'Doe',
    isActive: true,
    lastLoginAt: null,
    picture: null,
    ...overrides,
  };

  return new User(
    defaultAttributes,
    {
      id: new UUID('123e4567-e89b-12d3-a456-426614174000'),
      createdAt: new Date('2024-01-01T00:00:00.000Z'),
      updatedAt: new Date('2024-01-01T00:00:00.000Z'),
      createdBy: new UUID('550e8400-e29b-41d4-a716-446655440001'),
      updatedBy: new UUID('550e8400-e29b-41d4-a716-446655440001'),
    }
  );
}

export function createMockUserList(count: number = 3): User[] {
  return Array.from({ length: count }, (_, index) =>
    createMockUser({
      email: `user${index}@example.com`,
      firstName: `User${index}`,
    })
  );
}