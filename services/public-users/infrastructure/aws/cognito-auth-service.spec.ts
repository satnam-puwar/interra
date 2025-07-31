import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import { CognitoAuthService } from './cognito-auth-service';
import type { IAuthService } from '@domain/interfaces';

// Create mock instances that will be used in the tests
const mockCognitoClientInstance = {
  send: vi.fn(),
};

const mockJwtVerifierInstance = {
  verify: vi.fn(),
};

// Mock the AWS SDK before any imports happen
vi.mock('@aws-sdk/client-cognito-identity-provider', () => ({
  CognitoIdentityProviderClient: vi.fn(() => mockCognitoClientInstance),
  SignUpCommand: vi.fn(),
  ConfirmSignUpCommand: vi.fn(),
  InitiateAuthCommand: vi.fn(),
}));

// Mock JWT verifier
vi.mock('aws-jwt-verify', () => ({
  CognitoJwtVerifier: {
    create: vi.fn(() => mockJwtVerifierInstance),
  },
}));

describe('CognitoAuthService', () => {
  let authService: IAuthService;

  beforeEach(() => {
    // Reset all mocks before each test
    vi.resetAllMocks();

    // Create fresh mock instances for each test
    mockCognitoClientInstance.send.mockReset();
    mockJwtVerifierInstance.verify.mockReset();

    // Create service instance
    authService = new CognitoAuthService();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('registerWithCognito', () => {
    it('should register user successfully', async () => {
      // Arrange
      mockCognitoClientInstance.send.mockResolvedValue({
        UserSub: 'test-cognito-id-123',
        UserConfirmed: false,
      });

      // Act
      const result = await authService.registerWithCognito(
        'test@example.com',
        'Password123!',
        'John',
        'Doe',
        'test_1',
        'delhi',
        'Male',
        '12345'
      );

      console.log("re===>", result);

      // Assert
      expect(result).toEqual({
        cognitoId: 'test-cognito-id-123',
        requiresVerification: true,
      });
      expect(mockCognitoClientInstance.send).toHaveBeenCalledOnce();
    });

    it('should handle existing user error', async () => {
      // Arrange
      const error = new Error('User already exists');
      error.name = 'UsernameExistsException';
      mockCognitoClientInstance.send.mockRejectedValue(error);

      // Act & Assert
      await expect(authService.registerWithCognito(
        'existing@example.com',
        'Password123!',
        'John',
        'Doe',
        'test_1',
        'delhi',
        'Male',
        '12345'
      )).rejects.toThrow('User with this email already exists');
    });

    it('should handle invalid password error', async () => {
      // Arrange
      const error = new Error('Password too weak');
      error.name = 'InvalidPasswordException';
      mockCognitoClientInstance.send.mockRejectedValue(error);

      // Act & Assert
      await expect(authService.registerWithCognito(
        'test@example.com',
        'weak',
        'John',
        'Doe',
        'test_1',
        'delhi',
        'Male',
        '12345'
      )).rejects.toThrow('Password does not meet requirements');
    });
  });

  describe('loginWithCognito', () => {
    it('should login user successfully', async () => {
      // Arrange
      mockCognitoClientInstance.send.mockResolvedValue({
        AuthenticationResult: {
          AccessToken: 'access-token',
          IdToken: 'id-token',
          RefreshToken: 'refresh-token',
        },
      });

      mockJwtVerifierInstance.verify.mockResolvedValue({
        sub: 'test-cognito-id-123',
        email: 'test@example.com',
        email_verified: true,
        'cognito:username': 'test@example.com',
        given_name: 'John',
        family_name: 'Doe',
      });

      // Act
      const result = await authService.loginWithCognito(
        'test@example.com',
        'Password123!'
      );

      // Assert
      expect(result).toEqual({
        accessToken: 'access-token',
        idToken: 'id-token',
        refreshToken: 'refresh-token',
        cognitoUser: expect.objectContaining({
          cognitoId: 'test-cognito-id-123',
          email: 'test@example.com',
        }),
      });
    });

    it('should handle invalid credentials', async () => {
      // Arrange
      const error = new Error('Invalid credentials');
      error.name = 'NotAuthorizedException';
      mockCognitoClientInstance.send.mockRejectedValue(error);

      // Act & Assert
      await expect(authService.loginWithCognito(
        'test@example.com',
        'wrongpassword'
      )).rejects.toThrow('Invalid credentials or user not verified');
    });

    it('should handle unconfirmed user', async () => {
      // Arrange
      const error = new Error('User not confirmed');
      error.name = 'UserNotConfirmedException';
      mockCognitoClientInstance.send.mockRejectedValue(error);

      // Act & Assert
      await expect(authService.loginWithCognito(
        'unconfirmed@example.com',
        'Password123!'
      )).rejects.toThrow('Please verify your email before logging in');
    });
  });

  describe('verifyUserWithCognito', () => {
    it('should verify user successfully', async () => {
      // Arrange
      mockCognitoClientInstance.send.mockResolvedValue({
      });

      // Act & Assert
      await expect(authService.verifyUserWithCognito(
        'test_1',
        '123456'
      )).resolves.not.toThrow();
    });

    it('should handle invalid confirmation code', async () => {
      // Arrange
      const error = new Error('Code mismatch');
      error.name = 'CodeMismatchException';
      mockCognitoClientInstance.send.mockRejectedValue(error);

      // Act & Assert
      await expect(authService.verifyUserWithCognito(
        'test_1',
        'invalid'
      )).rejects.toThrow('Invalid confirmation code');
    });
  });
});