// import { User } from '@domain/entities';
// import { UUID } from '@intterra/shared-domain/value-objects';
// import type { UserAttributes } from '@domain/entities';

// export function createMockUser(overrides: Partial<UserAttributes> = {}): User {
//   const defaultAttributes: UserAttributes = {
//     cognitoId: 'test-cognito-id-123',
//     email: 'test@example.com',
//     firstName: 'John',
//     lastName: 'Doe',
//     isActive: true,
//     lastLoginAt: null,
//     ...overrides,
//   };

//   return new User(
//     defaultAttributes,
//     new UUID('123e4567-e89b-12d3-a456-426614174000'),
//     new Date('2024-01-01T00:00:00.000Z'),
//     new Date('2024-01-01T00:00:00.000Z')
//   );
// }

// export function createMockUserList(count: number = 3): User[] {
//   return Array.from({ length: count }, (_, index) =>
//     createMockUser({
//       cognitoId: `test-cognito-id-${index}`,
//       email: `user${index}@example.com`,
//       firstName: `User${index}`,
//     })
//   );
// }