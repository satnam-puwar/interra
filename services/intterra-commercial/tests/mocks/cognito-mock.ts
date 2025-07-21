// import type { CognitoUser, CognitoAuthResponse } from '@domain/interfaces';

// export function createMockCognitoUser(overrides: Partial<CognitoUser> = {}): CognitoUser {
//   return {
//     cognitoId: 'test-cognito-id-123',
//     email: 'test@example.com',
//     emailVerified: true,
//     username: 'test@example.com',
//     attributes: {
//       firstName: 'John',
//       lastName: 'Doe',
//     },
//     ...overrides,
//   };
// }

// export function createMockCognitoAuthResponse(overrides: Partial<CognitoAuthResponse> = {}): CognitoAuthResponse {
//   return {
//     accessToken: 'mock-access-token',
//     idToken: 'mock-id-token',
//     refreshToken: 'mock-refresh-token',
//     cognitoUser: createMockCognitoUser(),
//     ...overrides,
//   };
// }

// export const mockCognitoResponses = {
//   registration: {
//     cognitoId: 'test-cognito-id-123',
//     requiresVerification: true,
//   },
//   login: createMockCognitoAuthResponse(),
//   tokenRefresh: {
//     accessToken: 'new-access-token',
//     idToken: 'new-id-token',
//   },
// };