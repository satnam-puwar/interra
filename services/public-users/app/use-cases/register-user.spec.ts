import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { RegisterUserUseCase } from './register-user';
import type { RegisterUserRequest } from './register-user';
import type { IUserService, IOtpService } from '@domain/interfaces';
import type { User } from '@domain/entities';
import { createMockUser } from '../../tests/mocks/user-mock';
import { UUID } from '@intterra/shared-domain/value-objects';

// Mock services
function mockUserService(): MockedObject<IUserService> {
  return {
    registerUser: vi.fn(),
    loginUser: vi.fn(),
  } as MockedObject<IUserService>;
}

function mockOtpService(): MockedObject<IOtpService> {
  return {
    generateAndSendOtp: vi.fn(),
    verifyOtp: vi.fn(),
  } as MockedObject<IOtpService>;
}

describe('RegisterUserUseCase', () => {
  let userService: MockedObject<IUserService>;
  let otpService: MockedObject<IOtpService>;
  let useCase: RegisterUserUseCase;
  let mockUser: User;

  beforeEach(() => {
    userService = mockUserService();
    otpService = mockOtpService();
    useCase = new RegisterUserUseCase(userService, otpService);
    mockUser = createMockUser({ email: 'test@example.com' });

    vi.clearAllMocks();
  });

  describe('constructor', () => {
    it('should create use case with service dependencies', () => {
      const newUserService = mockUserService();
      const newOtpService = mockOtpService();
      const newUseCase = new RegisterUserUseCase(newUserService, newOtpService);

      expect(newUseCase).toBeInstanceOf(RegisterUserUseCase);
      expect(newUseCase).toBeDefined();
    });

    it('should handle null services gracefully in constructor', () => {
      expect(() => new RegisterUserUseCase(null as any, null as any)).not.toThrow();
    });
  });

  describe('execute - new user requiring verification', () => {
    it('should register user and send OTP when verification is required', async () => {
      // Arrange
      const request: RegisterUserRequest = { email: 'newuser@example.com' };
      const registrationResult = { user: mockUser, requiresVerification: true };

      userService.registerUser.mockResolvedValue(registrationResult);
      otpService.generateAndSendOtp.mockResolvedValue(undefined);

      // Act
      const result = await useCase.execute(request);

      // Assert
      expect(userService.registerUser).toHaveBeenCalledWith({ email: 'newuser@example.com' });
      expect(userService.registerUser).toHaveBeenCalledTimes(1);

      expect(otpService.generateAndSendOtp).toHaveBeenCalledWith({
        email: 'newuser@example.com',
        requestedBy: mockUser.id,
      });
      expect(otpService.generateAndSendOtp).toHaveBeenCalledTimes(1);

      expect(result).toEqual({
        user: mockUser,
        requiresVerification: true,
        message: 'Registration successful. Please check your email for OTP verification code.',
      });
    });

    it('should handle different email formats when verification is required', async () => {
      // Arrange
      const testEmails = [
        'user+tag@example.com',
        'user.name@example.co.uk',
        'user123@domain-with-dash.com',
        'тест@example.com', // Unicode email
      ];

      for (const email of testEmails) {
        const request: RegisterUserRequest = { email };
        const testUser = createMockUser({ email });
        const registrationResult = { user: testUser, requiresVerification: true };

        userService.registerUser.mockResolvedValue(registrationResult);
        otpService.generateAndSendOtp.mockResolvedValue(undefined);

        // Act
        const result = await useCase.execute(request);

        // Assert
        expect(userService.registerUser).toHaveBeenCalledWith({ email });
        expect(otpService.generateAndSendOtp).toHaveBeenCalledWith({
          email,
          requestedBy: testUser.id,
        });
        expect(result.requiresVerification).toBe(true);
        expect(result.user).toEqual(testUser);

        vi.clearAllMocks();
      }
    });

    it('should use registered user ID for OTP audit trail', async () => {
      // Arrange
      const request: RegisterUserRequest = { email: 'audit@example.com' };
      const userWithSpecificId = createMockUser({
        email: 'audit@example.com',
      });
      // Override the mock user's ID for this test
      const specificId = new UUID('a1b2c3d4-e5f6-7890-abcd-ef1234567890');
      Object.defineProperty(userWithSpecificId, 'id', {
        get: () => specificId,
        configurable: true,
      });

      const registrationResult = { user: userWithSpecificId, requiresVerification: true };

      userService.registerUser.mockResolvedValue(registrationResult);
      otpService.generateAndSendOtp.mockResolvedValue(undefined);

      // Act
      await useCase.execute(request);

      // Assert
      expect(otpService.generateAndSendOtp).toHaveBeenCalledWith({
        email: 'audit@example.com',
        requestedBy: specificId,
      });
    });

    it('should handle OTP service errors gracefully', async () => {
      // Arrange
      const request: RegisterUserRequest = { email: 'test@example.com' };
      const registrationResult = { user: mockUser, requiresVerification: true };

      userService.registerUser.mockResolvedValue(registrationResult);
      otpService.generateAndSendOtp.mockRejectedValue(new Error('OTP service unavailable'));

      // Act & Assert
      await expect(useCase.execute(request)).rejects.toThrow('OTP service unavailable');

      expect(userService.registerUser).toHaveBeenCalledWith({ email: 'test@example.com' });
      expect(otpService.generateAndSendOtp).toHaveBeenCalledWith({
        email: 'test@example.com',
        requestedBy: mockUser.id,
      });
    });

    it('should handle email service timeout errors', async () => {
      // Arrange
      const request: RegisterUserRequest = { email: 'timeout@example.com' };
      const registrationResult = { user: mockUser, requiresVerification: true };
      const timeoutError = new Error('Email service timeout');
      timeoutError.name = 'TimeoutError';

      userService.registerUser.mockResolvedValue(registrationResult);
      otpService.generateAndSendOtp.mockRejectedValue(timeoutError);

      // Act & Assert
      await expect(useCase.execute(request)).rejects.toThrow('Email service timeout');
    });
  });

  describe('execute - existing user not requiring verification', () => {
    it('should return existing user without sending OTP', async () => {
      // Arrange
      const request: RegisterUserRequest = { email: 'existing@example.com' };
      const existingUser = createMockUser({
        email: 'existing@example.com',
        firstName: 'Existing',
        lastName: 'User',
      });
      const registrationResult = { user: existingUser, requiresVerification: false };

      userService.registerUser.mockResolvedValue(registrationResult);

      // Act
      const result = await useCase.execute(request);

      // Assert
      expect(userService.registerUser).toHaveBeenCalledWith({ email: 'existing@example.com' });
      expect(userService.registerUser).toHaveBeenCalledTimes(1);

      // OTP service should NOT be called for existing users
      expect(otpService.generateAndSendOtp).not.toHaveBeenCalled();

      expect(result).toEqual({
        user: existingUser,
        requiresVerification: false,
        message: 'User already exists. Please login or request a new OTP if needed.',
      });
    });

    it('should handle existing user with different attributes', async () => {
      // Arrange
      const request: RegisterUserRequest = { email: 'premium@example.com' };
      const premiumUser = createMockUser({
        email: 'premium@example.com',
        firstName: 'Premium',
        lastName: 'Member',
        isActive: true,
        picture: 'https://example.com/avatar.jpg',
      });
      const registrationResult = { user: premiumUser, requiresVerification: false };

      userService.registerUser.mockResolvedValue(registrationResult);

      // Act
      const result = await useCase.execute(request);

      // Assert
      expect(result.user).toEqual(premiumUser);
      expect(result.requiresVerification).toBe(false);
      expect(result.message).toContain('User already exists');
      expect(otpService.generateAndSendOtp).not.toHaveBeenCalled();
    });

    it('should handle inactive existing users', async () => {
      // Arrange
      const request: RegisterUserRequest = { email: 'inactive@example.com' };
      const inactiveUser = createMockUser({
        email: 'inactive@example.com',
        isActive: false,
      });
      const registrationResult = { user: inactiveUser, requiresVerification: false };

      userService.registerUser.mockResolvedValue(registrationResult);

      // Act
      const result = await useCase.execute(request);

      // Assert
      expect(result.user.isActive).toBe(false);
      expect(result.requiresVerification).toBe(false);
      expect(otpService.generateAndSendOtp).not.toHaveBeenCalled();
    });
  });

  describe('execute - user service error handling', () => {
    it('should propagate user service registration errors', async () => {
      // Arrange
      const request: RegisterUserRequest = { email: 'error@example.com' };
      const registrationError = new Error('Database connection failed');

      userService.registerUser.mockRejectedValue(registrationError);

      // Act & Assert
      await expect(useCase.execute(request)).rejects.toThrow('Database connection failed');

      expect(userService.registerUser).toHaveBeenCalledWith({ email: 'error@example.com' });
      expect(otpService.generateAndSendOtp).not.toHaveBeenCalled();
    });

    it('should handle user service validation errors', async () => {
      // Arrange
      const request: RegisterUserRequest = { email: 'invalid-email' };
      const validationError = new Error('Invalid email format');
      validationError.name = 'ValidationError';

      userService.registerUser.mockRejectedValue(validationError);

      // Act & Assert
      await expect(useCase.execute(request)).rejects.toThrow('Invalid email format');
    });

    it('should handle user service network errors', async () => {
      // Arrange
      const request: RegisterUserRequest = { email: 'network@example.com' };
      const networkError = new Error('Network unavailable');
      networkError.name = 'NetworkError';

      userService.registerUser.mockRejectedValue(networkError);

      // Act & Assert
      await expect(useCase.execute(request)).rejects.toThrow('Network unavailable');
    });

    it('should handle null response from user service', async () => {
      // Arrange
      const request: RegisterUserRequest = { email: 'null@example.com' };

      userService.registerUser.mockResolvedValue(null as any);

      // Act & Assert
      await expect(useCase.execute(request)).rejects.toThrow();
    });
  });

  describe('execute - edge cases and validation', () => {
    it('should handle empty email string', async () => {
      // Arrange
      const request: RegisterUserRequest = { email: '' };
      const registrationResult = { user: mockUser, requiresVerification: true };

      userService.registerUser.mockResolvedValue(registrationResult);
      otpService.generateAndSendOtp.mockResolvedValue(undefined);

      // Act
      const result = await useCase.execute(request);

      // Assert
      expect(userService.registerUser).toHaveBeenCalledWith({ email: '' });
      expect(result).toBeDefined();
    });

    it('should handle very long email addresses', async () => {
      // Arrange
      const longEmail = 'a'.repeat(100) + '@' + 'b'.repeat(100) + '.com';
      const request: RegisterUserRequest = { email: longEmail };
      const longEmailUser = createMockUser({ email: longEmail });
      const registrationResult = { user: longEmailUser, requiresVerification: true };

      userService.registerUser.mockResolvedValue(registrationResult);
      otpService.generateAndSendOtp.mockResolvedValue(undefined);

      // Act
      const result = await useCase.execute(request);

      // Assert
      expect(userService.registerUser).toHaveBeenCalledWith({ email: longEmail });
      expect(result.user.email).toBe(longEmail);
    });

    it('should handle special characters in email', async () => {
      // Arrange
      const specialEmail = 'user+special.chars@sub-domain.example-site.co.uk';
      const request: RegisterUserRequest = { email: specialEmail };
      const specialUser = createMockUser({ email: specialEmail });
      const registrationResult = { user: specialUser, requiresVerification: true };

      userService.registerUser.mockResolvedValue(registrationResult);
      otpService.generateAndSendOtp.mockResolvedValue(undefined);

      // Act
      const result = await useCase.execute(request);

      // Assert
      expect(userService.registerUser).toHaveBeenCalledWith({ email: specialEmail });
      expect(otpService.generateAndSendOtp).toHaveBeenCalledWith({
        email: specialEmail,
        requestedBy: specialUser.id,
      });
      expect(result).toBeDefined();
    });

    it('should handle null or undefined request properties', async () => {
      // Act & Assert
      await expect(useCase.execute(null as any)).rejects.toThrow();
      await expect(useCase.execute(undefined as any)).rejects.toThrow();
      await expect(useCase.execute({} as any)).rejects.toThrow();
    });
  });

  describe('execute - response message validation', () => {
    it('should return correct message for new user registration', async () => {
      // Arrange
      const request: RegisterUserRequest = { email: 'new@example.com' };
      const registrationResult = { user: mockUser, requiresVerification: true };

      userService.registerUser.mockResolvedValue(registrationResult);
      otpService.generateAndSendOtp.mockResolvedValue(undefined);

      // Act
      const result = await useCase.execute(request);

      // Assert
      expect(result.message).toBe(
        'Registration successful. Please check your email for OTP verification code.',
      );
      expect(result.message).toContain('Registration successful');
      expect(result.message).toContain('OTP verification code');
    });

    it('should return correct message for existing user', async () => {
      // Arrange
      const request: RegisterUserRequest = { email: 'existing@example.com' };
      const registrationResult = { user: mockUser, requiresVerification: false };

      userService.registerUser.mockResolvedValue(registrationResult);

      // Act
      const result = await useCase.execute(request);

      // Assert
      expect(result.message).toBe(
        'User already exists. Please login or request a new OTP if needed.',
      );
      expect(result.message).toContain('User already exists');
      expect(result.message).toContain('login or request');
    });
  });

  describe('integration scenarios', () => {
    it('should handle concurrent registrations', async () => {
      // Arrange
      const requests = [
        { email: 'user1@example.com' },
        { email: 'user2@example.com' },
        { email: 'user3@example.com' },
      ];

      const users = requests.map(req => createMockUser({ email: req.email }));
      const registrationResults = users.map(user => ({ user, requiresVerification: true }));

      userService.registerUser
        .mockResolvedValueOnce(registrationResults[0])
        .mockResolvedValueOnce(registrationResults[1])
        .mockResolvedValueOnce(registrationResults[2]);

      otpService.generateAndSendOtp.mockResolvedValue(undefined);

      // Act
      const results = await Promise.all(requests.map(async req => useCase.execute(req)));

      // Assert
      expect(results).toHaveLength(3);
      results.forEach((result, index) => {
        expect(result.user.email).toBe(requests[index].email);
        expect(result.requiresVerification).toBe(true);
      });

      expect(userService.registerUser).toHaveBeenCalledTimes(3);
      expect(otpService.generateAndSendOtp).toHaveBeenCalledTimes(3);
    });

    it('should handle mixed registration scenarios', async () => {
      // Arrange
      const newUserRequest = { email: 'new@example.com' };
      const existingUserRequest = { email: 'existing@example.com' };

      const newUser = createMockUser({ email: 'new@example.com' });
      const existingUser = createMockUser({ email: 'existing@example.com' });

      userService.registerUser
        .mockResolvedValueOnce({ user: newUser, requiresVerification: true })
        .mockResolvedValueOnce({ user: existingUser, requiresVerification: false });

      otpService.generateAndSendOtp.mockResolvedValue(undefined);

      // Act
      const [newUserResult, existingUserResult] = await Promise.all([
        useCase.execute(newUserRequest),
        useCase.execute(existingUserRequest),
      ]);

      // Assert
      expect(newUserResult.requiresVerification).toBe(true);
      expect(newUserResult.message).toContain('Registration successful');

      expect(existingUserResult.requiresVerification).toBe(false);
      expect(existingUserResult.message).toContain('User already exists');

      expect(otpService.generateAndSendOtp).toHaveBeenCalledTimes(1);
      expect(otpService.generateAndSendOtp).toHaveBeenCalledWith({
        email: 'new@example.com',
        requestedBy: newUser.id,
      });
    });

    it('should handle service failures in concurrent scenarios', async () => {
      // Arrange
      const requests = [{ email: 'success@example.com' }, { email: 'failure@example.com' }];

      const successUser = createMockUser({ email: 'success@example.com' });

      userService.registerUser
        .mockResolvedValueOnce({ user: successUser, requiresVerification: true })
        .mockRejectedValueOnce(new Error('Registration failed'));

      otpService.generateAndSendOtp.mockResolvedValue(undefined);

      // Act & Assert
      const results = await Promise.allSettled(requests.map(async req => useCase.execute(req)));

      expect(results[0].status).toBe('fulfilled');
      expect(results[1].status).toBe('rejected');

      if (results[0].status === 'fulfilled') {
        expect(results[0].value.user.email).toBe('success@example.com');
      }

      if (results[1].status === 'rejected') {
        expect(results[1].reason.message).toBe('Registration failed');
      }
    });
  });

  describe('service instance validation', () => {
    it('should have correct method signatures', () => {
      expect(typeof useCase.execute).toBe('function');
    });

    it('should maintain service references', () => {
      expect((useCase as any).userService).toBe(userService);
      expect((useCase as any).otpService).toBe(otpService);
    });
  });
});
