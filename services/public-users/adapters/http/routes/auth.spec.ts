import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import authRoutes from './auth';
import { buildFastifyWithMockDI } from '../tests/server-factory';
import { createMockUser } from '../../../tests/mocks/user-mock';
// import { mockCognitoResponses } from '../tests/mocks/cognito-mock';

describe('auth routes', () => {
  let fastify: FastifyInstance;
  let mockUserService: any;

  beforeEach(async () => {
    // Create mock user service
    mockUserService = {
      registerUser: vi.fn(),
      verifyUser: vi.fn(),
      resendVerificationEmail: vi.fn(),
      loginUser: vi.fn(),
      requestPasswordReset: vi.fn(),
      resetPassword: vi.fn(),
      refreshTokens: vi.fn(),
    };

    // Build Fastify with mocked DI
    fastify = buildFastifyWithMockDI({
      userService: mockUserService,
    });

    // Register auth routes
    await fastify.register(authRoutes, { prefix: '/auth' });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
  });

  describe('POST /auth/register', () => {
    it('should register user successfully', async () => {
      // Arrange
      const user = createMockUser();
      const registrationPayload = {
        email: 'test@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        userName: 'test_1',
        address: 'delhi',
        gender: 'male',
        agencies: '123'
      };

      mockUserService.registerUser.mockResolvedValue({
        user,
        requiresVerification: true,
      });

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/register',
        payload: registrationPayload,
      });

      console.log("=====respknse", response.body);

      // Assert
      expect(response.statusCode).toBe(201);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual({
        user: {
          id: user.id.attributes.value,
          cognitoId: user.cognitoId,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          fullName: user.fullName,
          isActive: user.isActive,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.updatedAt.toISOString(),
          lastLoginAt: '',
        },
        requiresVerification: true,
        message: 'Registration successful. Please check your email for verification code.',
      });

      expect(mockUserService.registerUser).toHaveBeenCalledWith(registrationPayload);
    });

    it('should return 400 for invalid email', async () => {
      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/register',
        payload: {
          email: 'invalid-email',
          password: 'Password123!',
          firstName: 'John',
          lastName: 'Doe',
        },
      });

      // Assert
      expect(response.statusCode).toBe(400);
    });

    it('should return 400 for weak password', async () => {
      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/register',
        payload: {
          email: 'test@example.com',
          password: 'weak',
          firstName: 'John',
          lastName: 'Doe',
        },
      });

      // Assert
      expect(response.statusCode).toBe(400);
    });

    it('should return 400 for missing required fields', async () => {
      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/register',
        payload: {
          email: 'test@example.com',
          password: 'Password123!',
          // Missing firstName and lastName
        },
      });

      // Assert
      expect(response.statusCode).toBe(400);
    });
  });

  describe('POST /auth/verify-user', () => {
    it('should verify user successfully', async () => {
      // Arrange
      mockUserService.verifyUser.mockResolvedValue(undefined);

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/verify-user',
        payload: {
          userName: 'test_1',
          confirmationCode: '123456',
        },
      });

      // Assert
      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual({
        message: 'User verified successfully',
        success: true,
      });

      expect(mockUserService.verifyUser).toHaveBeenCalledWith(
        'test_1',
        '123456'
      );
    });

  });

  describe('POST /auth/login', () => {
    it('should login user successfully', async () => {
      // Arrange
      const user = createMockUser();
      const loginResponse = {
        user,
        accessToken: 'access-token',
        idToken: 'id-token',
        refreshToken: 'refresh-token',
      };

      mockUserService.loginUser.mockResolvedValue(loginResponse);

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/login',
        payload: {
          email: 'test@example.com',
          password: 'Password123!',
        },
      });

      // Assert
      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual({
        user: {
          id: user.id.attributes.value,
          cognitoId: user.cognitoId,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          fullName: user.fullName,
          isActive: user.isActive,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.updatedAt.toISOString(),
          lastLoginAt: '',
        },
        accessToken: 'access-token',
        idToken: 'id-token',
        refreshToken: 'refresh-token',
        message: 'Login successful',
      });
    });

    it('should return 400 for invalid credentials format', async () => {
      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/login',
        payload: {
          email: 'invalid-email',
          password: '',
        },
      });

      // Assert
      expect(response.statusCode).toBe(400);
    });
  });
});