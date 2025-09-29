import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import {
  type RegisterDTO,
  type SuccessResponseDTO,
  type RegisterUserDTO,
  type SuccessNewOtpResponseDTO,
  type RefreshTokenDTO,
} from '@app/dtos';

const registerSchema = Type.Object({
  email: Type.String({ format: 'email' }),
});

const verifyUserEmailSchema = Type.Object({
  email: Type.String({ format: 'email' }),
  otp: Type.String({ pattern: '^\\d{6}$' }),
});

const successResponseSchema = Type.Object({
  accessToken: Type.String(),
  refreshToken: Type.String(),
});

const refreshTokenRequestSchema = Type.Object({
  refreshToken: Type.String(),
});

const refreshTokenResponseSchema = Type.Object({
  accessToken: Type.String(),
  refreshToken: Type.String(),
});

const successNewOtpSchema = Type.Object({
  message: Type.String(),
  success: Type.Boolean(),
});

const registerResponseSchema = Type.Object({
  requiresVerification: Type.Boolean(),
});

const authRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { registerUserUseCase, otpService, userService } = fastify.diContainer;

  // Define the POST /register endpoint for user registration.
  fastify.post<{
    Body: RegisterDTO;
    Reply: RegisterUserDTO;
  }>(
    '/signup',
    {
      config: { auth: { allowAnonymous: true } },
      schema: {
        description:
          'Register a new user account. An OTP will be sent to the provided email address for verification.',
        summary: 'Register new user',
        tags: ['Authentication'],
        body: registerSchema,
        response: {
          201: registerResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await registerUserUseCase.execute({
        email: request.body.email,
      });
      if (!result.requiresVerification) {
        await otpService.generateAndSendOtp({ email: request.body.email });
      }
      reply.code(201);
      return {
        requiresVerification: true,
      };
    },
  );

  // Define the POST /signup/otp endpoint for OTP verification during registration
  fastify.post<{
    Body: { email: string; otp: string };
    Reply: SuccessResponseDTO;
  }>(
    '/signup/otp',
    {
      config: { auth: { allowAnonymous: true } },
      schema: {
        description:
          'Verify email address using OTP code during user registration. Returns access and refresh tokens upon successful verification.',
        summary: 'Verify registration OTP',
        tags: ['Authentication'],
        body: verifyUserEmailSchema,
        response: {
          200: successResponseSchema,
        },
      },
    },
    async (request, reply) => {
      // Verify the OTP first
      const { otpService } = fastify.diContainer;
      const otpResult = await otpService.verifyOtp({
        email: request.body.email,
        otpCode: request.body.otp, // Map 'otp' field to 'otpCode'
        // requestedBy is optional for verification
      });

      if (!otpResult.accessToken) {
        reply.code(400);
        return {
          message: 'Invalid or expired OTP',
          success: false,
        };
      }

      reply.code(200);
      return {
        accessToken: otpResult.accessToken,
        refreshToken: otpResult.refreshToken,
      };
    },
  );

  // Define the POST /resend-registration-otp endpoint for resending OTP during registration
  fastify.post<{
    Body: { email: string };
    Reply: SuccessNewOtpResponseDTO;
  }>(
    '/signup/otp/resend',
    {
      config: { auth: { allowAnonymous: true } },
      schema: {
        description: 'Resend OTP code to email address during user registration process',
        summary: 'Resend registration OTP',
        tags: ['Authentication'],
        body: Type.Object({
          email: Type.String({ format: 'email' }),
        }),
        response: {
          200: successNewOtpSchema,
        },
      },
    },
    async (request, reply) => {
      const { otpService } = fastify.diContainer;
      await otpService.generateAndSendOtp({
        email: request.body.email,
        // requestedBy is optional, so we can omit it for resend requests
      });

      reply.code(200);
      return {
        message: 'A new OTP has been sent to your email.',
        success: true,
      };
    },
  );

  // Define the POST /refresh endpoint for refreshing access tokens
  fastify.post<{
    Body: RefreshTokenDTO;
    Reply: { accessToken: string; refreshToken: string };
  }>(
    '/refresh',
    {
      config: { auth: { allowAnonymous: true } },
      schema: {
        description:
          'Refresh an expired access token using a valid refresh token. Returns new access and refresh tokens.',
        summary: 'Refresh access token',
        tags: ['Authentication'],
        body: refreshTokenRequestSchema,
        response: {
          200: refreshTokenResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const tokens = await userService.refreshAccessToken(request.body.refreshToken);

        reply.code(200);
        return {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        };
      } catch (error) {
        // Let the global error handler manage the response
        throw error;
      }
    },
  );
};

export default authRoutes;
