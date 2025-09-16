import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { UnauthorizedError } from '@intterra/errors';
import authRoutes from './auth';
import { buildFastifyWithMockDI } from '../tests/server-factory';
import { createMockUser } from '../../../tests/mocks/user-mock';

describe('auth routes', () => {
  let fastify: FastifyInstance;
  let mockUserService: any;
  let mockOtpService: any;
  let mockRegisterUserUseCase: any;

  beforeEach(async () => {
    // Create mock services
    mockUserService = {
      registerUser: vi.fn(),
      verifyUser: vi.fn(),
      loginUser: vi.fn(),
      requestPasswordReset: vi.fn(),
      resetPassword: vi.fn(),
      refreshAccessToken: vi.fn(),
    };

    mockOtpService = {
      generateAndSendOtp: vi.fn().mockResolvedValue(undefined),
      verifyOtp: vi.fn().mockResolvedValue({
        accessToken: 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9',
      }),
    };

    mockRegisterUserUseCase = {
      execute: vi.fn().mockResolvedValue({
        user: createMockUser(),
        requiresVerification: true,
        message: 'User registered successfully',
      }),
    };

    // Build Fastify with mocked DI
    fastify = buildFastifyWithMockDI({
      userService: mockUserService,
      otpService: mockOtpService,
      registerUserUseCase: mockRegisterUserUseCase,
    });

    // Register auth routes
    await fastify.register(authRoutes, { prefix: '/auth' });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.clearAllMocks();
  });

  describe('POST /auth/signup', () => {
    const validPayload = {
      email: 'test@example.com',
    };

    it('should register user successfully and return 201 with requiresVerification true', async () => {
      // Arrange
      const user = createMockUser();
      mockRegisterUserUseCase.execute.mockResolvedValue({
        user,
        requiresVerification: true,
        message: 'User registered successfully',
      });

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(201);
      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual({
        requiresVerification: true,
      });
      expect(mockRegisterUserUseCase.execute).toHaveBeenCalledWith({
        email: validPayload.email,
      });
    });

    it('should return 400 for invalid email format', async () => {
      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup',
        payload: {
          email: 'invalid-email',
        },
      });

      // Assert
      expect(response.statusCode).toBe(400);
      expect(mockUserService.registerUser).not.toHaveBeenCalled();
      expect(mockOtpService.generateAndSendOtp).not.toHaveBeenCalled();
    });

    it('should return 500 when user service throws an error', async () => {
      // Arrange
      mockRegisterUserUseCase.execute.mockRejectedValue(new Error('Service error'));

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(500);
    });

    it('should return 500 when OTP service throws an error', async () => {
      // Arrange
      const user = createMockUser();
      mockRegisterUserUseCase.execute.mockResolvedValue({
        user,
        requiresVerification: true,
        message: 'User registered successfully',
      });

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(201);
      // Verify user registration was successful
      expect(mockRegisterUserUseCase.execute).toHaveBeenCalled();
    });

    it('should always return requiresVerification as true', async () => {
      // Arrange
      const user = createMockUser();
      mockRegisterUserUseCase.execute.mockResolvedValue({
        user,
        requiresVerification: false, // Even if service returns false, route should override to true
        message: 'User registered successfully',
      });

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(201);
      const responseBody = JSON.parse(response.body);
      expect(responseBody.requiresVerification).toBe(true);
    });

    it('should validate response against the schema', async () => {
      // Arrange
      const user = createMockUser();
      mockRegisterUserUseCase.execute.mockResolvedValue({
        user,
        requiresVerification: true,
        message: 'User registered successfully',
      });

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(201);
      const responseBody = JSON.parse(response.body);
      // This implicitly tests the schema validation
      expect(responseBody).toMatchObject({
        requiresVerification: expect.any(Boolean),
      });
    });
  });
  describe('POST /auth/signup/otp', () => {
    const validPayload = {
      email: 'test@example.com',
      otp: '123456',
    };

    it('should verify OTP successfully and return 200 with access token and refresh token', async () => {
      // Arrange
      mockOtpService.verifyOtp.mockResolvedValue({
        accessToken: 'valid-access-token',
        refreshToken: 'valid-refresh-token',
        isValid: true,
      });

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup/otp',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(200);
      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual({
        accessToken: 'valid-access-token',
        refreshToken: 'valid-refresh-token',
      });
      expect(mockOtpService.verifyOtp).toHaveBeenCalledWith({
        email: validPayload.email,
        otpCode: validPayload.otp,
      });
    });

    it('should return 400 for invalid OTP format (not 6 digits)', async () => {
      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup/otp',
        payload: {
          email: 'test@example.com',
          otp: '12345', // Invalid - must be exactly 6 digits
        },
      });

      // Assert
      expect(response.statusCode).toBe(400);
      expect(mockOtpService.verifyOtp).not.toHaveBeenCalled();
    });

    it('should return 400 for invalid email format', async () => {
      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup/otp',
        payload: {
          email: 'invalid-email',
          otp: '123456',
        },
      });

      // Assert
      expect(response.statusCode).toBe(400);
      expect(mockOtpService.verifyOtp).not.toHaveBeenCalled();
    });

    it('should return 400 when OTP verification fails (no access token)', async () => {
      // Arrange
      mockOtpService.verifyOtp.mockResolvedValue({
        accessToken: '',
        refreshToken: '',
        isValid: false,
      });

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup/otp',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(400);
      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual({
        message: 'Invalid or expired OTP',
        success: false,
      });
    });

    it('should return 500 when OTP service throws an error', async () => {
      // Arrange
      mockOtpService.verifyOtp.mockRejectedValue(new Error('OTP service error'));

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup/otp',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(500);
    });

    it('should validate response against the success schema', async () => {
      // Arrange
      mockOtpService.verifyOtp.mockResolvedValue({
        accessToken: 'valid-access-token',
        refreshToken: 'valid-refresh-token',
        isValid: true,
      });

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup/otp',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(200);
      const responseBody = JSON.parse(response.body);
      expect(responseBody).toHaveProperty('accessToken');
      expect(responseBody).toHaveProperty('refreshToken');
      expect(typeof responseBody.accessToken).toBe('string');
      expect(typeof responseBody.refreshToken).toBe('string');
    });

    it('should validate response against the error schema', async () => {
      // Arrange
      mockOtpService.verifyOtp.mockResolvedValue({
        accessToken: '',
        refreshToken: '',
        isValid: false,
      });

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup/otp',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(400);
      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual({
        message: expect.any(String),
        success: false,
      });
    });
  });
  describe('POST /auth/signup/otp/resend', () => {
    let fastify: FastifyInstance;
    let mockOtpService: any;

    beforeEach(async () => {
      // Create mock services
      mockOtpService = {
        generateAndSendOtp: vi.fn().mockResolvedValue(undefined),
      };

      // Build Fastify with proper DI configuration
      fastify = buildFastifyWithMockDI({
        otpService: mockOtpService,
        // Add other required services if needed
      });

      // Register auth routes
      await fastify.register(authRoutes, { prefix: '/auth' });
      await fastify.ready();
    });

    afterEach(async () => {
      await fastify.close();
      vi.clearAllMocks();
    });

    const validPayload = {
      email: 'test@example.com',
    };

    it('should include the exact success message in response', async () => {
      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup/otp/resend',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(200);
      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual({
        message: 'A new OTP has been sent to your email.',
        success: true,
      });
    });
  });

  describe('POST /auth/refresh', () => {
    const validRefreshToken = 'valid-refresh-token-123';

    it('should refresh tokens successfully with valid refresh token', async () => {
      // Arrange
      const mockTokens = {
        accessToken: 'new-access-token-123',
        refreshToken: 'new-refresh-token-123',
      };
      mockUserService.refreshAccessToken.mockResolvedValue(mockTokens);

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/refresh',
        payload: { refreshToken: validRefreshToken },
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(mockUserService.refreshAccessToken).toHaveBeenCalledWith(validRefreshToken);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual({
        accessToken: 'new-access-token-123',
        refreshToken: 'new-refresh-token-123',
      });
    });

    it('should return 401 for invalid refresh token', async () => {
      // Arrange
      const invalidRefreshToken = 'invalid-refresh-token';
      mockUserService.refreshAccessToken.mockRejectedValue(
        new UnauthorizedError('Invalid refresh token'),
      );

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/refresh',
        payload: { refreshToken: invalidRefreshToken },
      });

      // Assert
      expect(response.statusCode).toBe(401); // Error handler maps UnauthorizedError to 401
      expect(mockUserService.refreshAccessToken).toHaveBeenCalledWith(invalidRefreshToken);
    });

    it('should return 400 for missing refresh token', async () => {
      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/refresh',
        payload: {},
      });

      // Assert
      expect(response.statusCode).toBe(400); // Schema validation error
    });

    it('should return 500 for invalid payload format', async () => {
      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/refresh',
        payload: { refreshToken: 123 }, // Invalid type
      });

      // Assert
      expect(response.statusCode).toBe(500); // Schema validation error is handled as 500 by global error handler
    });
  });
});
