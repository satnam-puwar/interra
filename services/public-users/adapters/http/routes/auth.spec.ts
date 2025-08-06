import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import authRoutes from './auth';
import { buildFastifyWithMockDI } from '../tests/server-factory';
import { createMockUser } from '../../../tests/mocks/user-mock';

describe('auth routes', () => {
  let fastify: FastifyInstance;
  let mockUserService: any;
  let mockOtpService: any;

  beforeEach(async () => {
    // Create mock services
    mockUserService = {
      registerUser: vi.fn(),
      verifyUser: vi.fn(),
      loginUser: vi.fn(),
      requestPasswordReset: vi.fn(),
      resetPassword: vi.fn(),
      refreshTokens: vi.fn(),
    };

    mockOtpService = {
      generateAndSendOtp: vi.fn().mockResolvedValue(undefined),
      verifyOtp: vi.fn().mockResolvedValue({
        accessToken: 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9'
      }),
    };

    // Build Fastify with mocked DI
    fastify = buildFastifyWithMockDI({
      userService: mockUserService,
      otpService: mockOtpService,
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
      email: 'test@example.com'
    };

    it('should register user successfully and return 201 with requiresVerification true', async () => {
      // Arrange
      const user = createMockUser();
      mockUserService.registerUser.mockResolvedValue({
        user,
        requiresVerification: true,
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
        requiresVerification: true
      });
      expect(mockUserService.registerUser).toHaveBeenCalledWith(validPayload);
      expect(mockOtpService.generateAndSendOtp).toHaveBeenCalledWith(validPayload.email);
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
      mockUserService.registerUser.mockRejectedValue(new Error('Service error'));

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(500);
      expect(mockOtpService.generateAndSendOtp).not.toHaveBeenCalled();
    });

    it('should return 500 when OTP service throws an error', async () => {
      // Arrange
      const user = createMockUser();
      mockUserService.registerUser.mockResolvedValue({
        user,
        requiresVerification: true,
      });
      mockOtpService.generateAndSendOtp.mockRejectedValue(new Error('OTP service error'));

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(500);
      // Verify user registration was successful before OTP failed
      expect(mockUserService.registerUser).toHaveBeenCalled();
    });

    it('should always return requiresVerification as true', async () => {
      // Arrange
      const user = createMockUser();
      mockUserService.registerUser.mockResolvedValue({
        user,
        requiresVerification: false, // Even if service returns false, route should override to true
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
      mockUserService.registerUser.mockResolvedValue({
        user,
        requiresVerification: true,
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
        requiresVerification: expect.any(Boolean)
      });
    });
  });
  describe('POST /auth/signup/otp', () => {
    const validPayload = {
      email: 'test@example.com',
      otp: '123456'
    };

    it('should verify OTP successfully and return 200 with access token', async () => {
      // Arrange
      mockOtpService.verifyOtp.mockResolvedValue({
        accessToken: 'valid-access-token'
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
        accessToken: 'valid-access-token'
      });
      expect(mockOtpService.verifyOtp).toHaveBeenCalledWith(validPayload);
    });

    it('should return 400 for invalid OTP format (not 6 digits)', async () => {
      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup/otp',
        payload: {
          email: 'test@example.com',
          otp: '12345' // Invalid - must be exactly 6 digits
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
          otp: '123456'
        },
      });

      // Assert
      expect(response.statusCode).toBe(400);
      expect(mockOtpService.verifyOtp).not.toHaveBeenCalled();
    });

    it('should return 400 when OTP verification fails (no access token)', async () => {
      // Arrange
      mockOtpService.verifyOtp.mockResolvedValue({
        accessToken: null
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
        success: false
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
        accessToken: 'valid-access-token'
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
      expect(typeof responseBody.accessToken).toBe('string');
    });

    it('should validate response against the error schema', async () => {
      // Arrange
      mockOtpService.verifyOtp.mockResolvedValue({
        accessToken: null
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
        success: false
      });
    });
  });
  describe('POST /auth/signup/otp/resend', () => {
    let fastify: FastifyInstance;
    let mockOtpService: any;

    beforeEach(async () => {
      // Create mock services
      mockOtpService = {
        generateAndSendOtp: vi.fn().mockImplementation(async (email: string) => {
          // Simulate successful OTP generation
          console.log(`Mock OTP generated for ${email}`);
          return Promise.resolve();
        }),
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
      email: 'test@example.com'
    };

    it('should include the exact success message in response', async () => {
      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup/otp/resend',
        payload: validPayload,
      });

      // Log response for debugging
      console.log('Test Response:', {
        status: response.statusCode,
        body: response.body
      });

      // Assert
      expect(response.statusCode).toBe(200);
      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual({
        message: 'A new OTP has been sent to your email.',
        success: true,
      });
    });

    // Add this temporary test to check what's actually being returned
    it('debug - check actual response', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/auth/signup/otp/resend',
        payload: validPayload,
      });
      console.log('DEBUG Response:', {
        status: response.statusCode,
        body: response.body
      });
      expect(true).toBe(true); // Just to see the console output
    });
  });
});