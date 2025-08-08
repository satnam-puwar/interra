import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type {
  RegisterDTO,
  LoginDTO,
  LoginResponseDTO,
  SuccessResponseDTO,
  RegisterUserDTO,
  SuccessNewOtpResponseDTO
} from '@app/dtos';
import type { UserDTO } from '@app/dtos';
import type { User } from '@domain/entities';

// Define the schema for user registration requests.
// This includes validation rules for fields like email, password, and user details.
const registerSchema = Type.Object({
  email: Type.String({ format: 'email' })
});

// Define the schema for user login requests.
// This validates the email and password fields.
const loginSchema = Type.Object({
  email: Type.String({ format: 'email' }),
  password: Type.String({ minLength: 1 }),
});


// Define the schema for verifying a user.
// This validates the username and confirmation code fields.
const verifyUserEmailSchema = Type.Object({
  email: Type.String({ format: 'email' }),
  otp: Type.String({ pattern: '^\\d{6}$' }),
});
// Define the schema for the user response object.
// This ensures consistent formatting of user data in API responses.
const userResponseSchema = Type.Object({
  id: Type.String(),
  email: Type.String(),
  firstName: Type.String(),
  lastName: Type.String(),
  fullName: Type.String(),
  isActive: Type.Boolean(),
  createdAt: Type.String(),
  updatedAt: Type.String(),
  lastLoginAt: Type.Optional(Type.String()),
});


// Define the schema for login response.
// This includes user details and tokens for authentication.
const loginResponseSchema = Type.Object({
  user: userResponseSchema,
  accessToken: Type.String(),
  refreshToken: Type.String(),
  message: Type.String(),
});

// Define the schema for success responses.
// This is used for endpoints like email verification.
const successResponseSchema = Type.Object({
  accessToken: Type.String()
});
const successNewOtpSchema = Type.Object({
  message: Type.String(),
  success: Type.Boolean()
});


// Define the schema for registration response.
// This includes user details and a flag indicating if verification is required.
const registerResponseSchema = Type.Object({
  requiresVerification: Type.Boolean()
});


// Utility function to transform a User domain entity into a UserDTO.
// This ensures consistent formatting of user data across the application.
const toUserDto = (user: User): UserDTO => ({
  id: user.id.attributes.value,
  email: user.email,
  firstName: user.firstName,
  lastName: user.lastName,
  fullName: user.fullName,
  isActive: user.isActive,
  createdAt: user.createdAt.toISOString(),
  updatedAt: user.updatedAt.toISOString(),
  lastLoginAt: user.attributes.lastLoginAt?.toISOString() ?? "",
});



// Define the authentication routes for the Fastify server.
// These include endpoints for registration, login, and email verification.
const authRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {

  // Extract the user service from the Fastify DI container.
  const { userService } = fastify.diContainer;


  // Define the POST /register endpoint for user registration.
  fastify.post<{
    Body: RegisterDTO;
    Reply: RegisterUserDTO;
  }>(
    '/signup',
    {
      schema: {
        body: registerSchema,
        response: {
          201: registerResponseSchema,
        }
      },
    },
    async (request, reply) => {
      // Handle user registration logic and return the response.
      const payload = request.body;

      // First, register the user with
      const result = await userService.registerUser(payload);

      // Then, generate and send OTP for additional verification
      const { otpService } = fastify.diContainer;
      await otpService.generateAndSendOtp({
        email: payload.email,
        requestedBy: result.user.id, // Use the registered user's ID for audit
      });

      reply.code(201);
      return {
        user: toUserDto(result.user),
        requiresVerification: true, // Always require OTP verification
        message: 'Registration successful. Please check your email for OTP verification code.',
      };
    }
  );


  // Define the POST /login endpoint for user login.
  fastify.post<{
    Body: LoginDTO
    Reply: LoginResponseDTO;
  }>(
    '/login',
    {
      schema: {
        body: loginSchema,
        response: {
          200: loginResponseSchema,
        },

      },
    },
    async (request, reply) => {
      // Handle user login logic and return the response.
      const payload = request.body;
      const result = await userService.loginUser(payload);
      reply.code(200);
      return {
        user: toUserDto(result.user),
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        message: 'Login successful',
      };
    }
  );
  // Define the POST /signup/otp endpoint for OTP verification during registration
  fastify.post<{
    Body: { email: string; otp: string };
    Reply: SuccessResponseDTO;
  }>(
    '/signup/otp',
    {
      schema: {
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
        accessToken: otpResult.accessToken
      };
    }
  );

  // Define the POST /resend-registration-otp endpoint for resending OTP during registration
  fastify.post<{
    Body: { email: string };
    Reply: SuccessNewOtpResponseDTO;
  }>(
    '/signup/otp/resend',
    {
      schema: {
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
    }
  );


};

// Export the authentication routes for use in the Fastify server.
export default authRoutes;