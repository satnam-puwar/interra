import { describe, it, beforeEach, expect, vi } from 'vitest';
import { UserService } from './user';
import type {
  UserRepository,
  IAuthService,
  CreateUserPayload,
  LoginPayload,
} from '@domain/interfaces';
import { createMockUser } from '../../tests/mocks/user-mock';
import { createMockCognitoAuthResponse, mockCognitoResponses } from '../../tests/mocks/cognito-mock';
import { NotFoundError, ValidationError, UnauthorizedError } from '@intterra/errors';

describe('UserService with Cognito', () => {
  let userRepo: ReturnType<typeof mockUserRepo>;
  let authService: ReturnType<typeof mockAuthService>;
  let service: UserService;

  function mockUserRepo(): UserRepository {
    return {
      add: vi.fn(),
      getByCognitoId: vi.fn(),
      getByEmail: vi.fn(),
      updateByCognitoId: vi.fn(),
    } as unknown as UserRepository;
  }

  function mockAuthService(): IAuthService {
    return {
      registerWithCognito: vi.fn(),
      loginWithCognito: vi.fn(),
      verifyUserWithCognito: vi.fn(),

    } as unknown as IAuthService;
  }

  beforeEach(() => {
    userRepo = mockUserRepo();
    authService = mockAuthService();
    service = new UserService(userRepo, authService);
  });

  describe('registerUser', () => {
    it('should register user successfully', async () => {
      // Arrange
      const payload: CreateUserPayload = {
        email: 'test@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        userName: 'john_1',
        address: "delhi",
        gender: 'Male',
        agencies: '123'
      };

      const user = createMockUser();

      (userRepo.getByEmail as any).mockResolvedValue(null);
      (authService.registerWithCognito as any).mockResolvedValue(mockCognitoResponses.registration);
      (userRepo.add as any).mockResolvedValue(user);

      // Act
      const result = await service.registerUser(payload);

      // Assert
      expect(result).toEqual({
        user,
        requiresVerification: true,
      });
      expect(authService.registerWithCognito).toHaveBeenCalledWith(
        payload.email,
        payload.password,
        payload.firstName,
        payload.lastName,
        payload.userName,
        payload.address,
        payload.gender,
        payload.agencies
      );
      expect(userRepo.add).toHaveBeenCalledWith({
        cognitoId: mockCognitoResponses.registration.cognitoId,
        email: payload.email.toLowerCase(),
        firstName: payload.firstName.trim(),
        lastName: payload.lastName.trim(),
        lastLoginAt: null,
      });
    });

    it('should throw error for invalid email', async () => {
      // Arrange
      const payload: CreateUserPayload = {
        email: 'invalid-email',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        userName: 'john_1',
        address: "delhi",
        gender: 'Male',
        agencies: '123'

      };

      // Act & Assert
      await expect(service.registerUser(payload))
        .rejects.toThrow(ValidationError);
    });

    it('should throw error for existing user', async () => {
      // Arrange
      const payload: CreateUserPayload = {
        email: 'existing@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        userName: 'john_1',
        address: "delhi",
        gender: 'Male',
        agencies: '123'
      };

      const existingUser = createMockUser({ email: payload.email });
      (userRepo.getByEmail as any).mockResolvedValue(existingUser);

      // Act & Assert
      await expect(service.registerUser(payload))
        .rejects.toThrow(ValidationError);
    });

    it('should handle Cognito registration failure', async () => {
      // Arrange
      const payload: CreateUserPayload = {
        email: 'test@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        userName: 'john_1',
        address: "delhi",
        gender: 'Male',
        agencies: '123'
      };

      (userRepo.getByEmail as any).mockResolvedValue(null);
      (authService.registerWithCognito as any).mockRejectedValue(
        new Error('User with this email already exists')
      );

      // Act & Assert
      await expect(service.registerUser(payload))
        .rejects.toThrow(ValidationError);
    });
  });

  describe('loginUser', () => {
    it('should login user successfully', async () => {
      // Arrange
      const payload: LoginPayload = {
        email: 'test@example.com',
        password: 'Password123!',
      };

      const user = createMockUser();
      const cognitoResponse = createMockCognitoAuthResponse();

      (authService.loginWithCognito as any).mockResolvedValue(cognitoResponse);
      (userRepo.getByCognitoId as any).mockResolvedValue(user);
      (userRepo.updateByCognitoId as any).mockResolvedValue(user);

      // Act
      const result = await service.loginUser(payload);

      // Assert
      expect(result).toEqual({
        user,
        accessToken: cognitoResponse.accessToken,
        idToken: cognitoResponse.idToken,
        refreshToken: cognitoResponse.refreshToken,
      });
      expect(authService.loginWithCognito).toHaveBeenCalledWith(
        payload.email,
        payload.password
      );
    });

    it('should throw error for user not found in local DB', async () => {
      // Arrange
      const payload: LoginPayload = {
        email: 'test@example.com',
        password: 'Password123!',
      };

      const cognitoResponse = createMockCognitoAuthResponse();

      (authService.loginWithCognito as any).mockResolvedValue(cognitoResponse);
      (userRepo.getByCognitoId as any).mockResolvedValue(null);

      // Act & Assert
      await expect(service.loginUser(payload))
        .rejects.toThrow(NotFoundError);
    });

    it('should throw error for inactive user', async () => {
      // Arrange
      const payload: LoginPayload = {
        email: 'test@example.com',
        password: 'Password123!',
      };

      const user = createMockUser({ isActive: false });
      const cognitoResponse = createMockCognitoAuthResponse();

      (authService.loginWithCognito as any).mockResolvedValue(cognitoResponse);
      (userRepo.getByCognitoId as any).mockResolvedValue(user);

      // Act & Assert
      await expect(service.loginUser(payload))
        .rejects.toThrow(UnauthorizedError);
    });

    it('should handle email verification error', async () => {
      // Arrange
      const payload: LoginPayload = {
        email: 'test@example.com',
        password: 'Password123!',
      };

      (authService.loginWithCognito as any).mockRejectedValue(
        new Error('Please verify your email before logging in')
      );

      // Act & Assert
      await expect(service.loginUser(payload))
        .rejects.toThrow(UnauthorizedError);
    });
  });

  describe('verifyUser', () => {
    it('should verify user successfully', async () => {
      // Arrange
      (authService.verifyUserWithCognito as any).mockResolvedValue(undefined);

      // Act & Assert
      await expect(service.verifyUser('test_1', '123456'))
        .resolves.not.toThrow();
      expect(authService.verifyUserWithCognito).toHaveBeenCalledWith(
        'test_1',
        '123456'
      );
    });
  });


});