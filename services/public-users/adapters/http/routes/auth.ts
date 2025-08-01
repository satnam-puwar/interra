import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type {
  RegisterDTO,
  LoginDTO,
  LoginResponseDTO,
  SuccessResponseDTO,
  RegisterUserDTO,
  VerifyUserDTO
} from '@app/dtos';
import type { UserDTO } from '@app/dtos';
import type { User } from '@domain/entities';

// Define the schema for user registration requests.
// This includes validation rules for fields like email, password, and user details.
const registerSchema = Type.Object({
  email: Type.String({ format: 'email' }),
  password: Type.String({ minLength: 8 }),
  firstName: Type.String({ minLength: 1 }),
  lastName: Type.String({ minLength: 1 }),
  userName: Type.String({ minLength: 1 }),
  address: Type.String({ minLength: 1 }),
  gender: Type.String({ minLength: 1 }),
  agencies: Type.String({ minLength: 1 }),
});

// Define the schema for user login requests.
// This validates the email and password fields.
const loginSchema = Type.Object({
  email: Type.String({ format: 'email' }),
  password: Type.String({ minLength: 1 }),
});


// Define the schema for verifying a user.
// This validates the username and confirmation code fields.
const verifyUserSchema = Type.Object({
  userName: Type.String({ minLength: 1 }),
  confirmationCode: Type.String({ minLength: 1 }),
});

// Define the schema for the user response object.
// This ensures consistent formatting of user data in API responses.
const userResponseSchema = Type.Object({
  id: Type.String(),
  cognitoId: Type.String(),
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
  idToken: Type.String(),
  refreshToken: Type.String(),
  message: Type.String(),
});

// Define the schema for success responses.
// This is used for endpoints like email verification.
const successResponseSchema = Type.Object({
  message: Type.String(),
  success: Type.Boolean(),
});


// Define the schema for registration response.
// This includes user details and a flag indicating if verification is required.
const registerResponseSchema = Type.Object({
  user: userResponseSchema,
  requiresVerification: Type.Boolean(),
  message: Type.String(),
});


// Utility function to transform a User domain entity into a UserDTO.
// This ensures consistent formatting of user data across the application.
const toUserDto = (user: User): UserDTO => ({
  id: user.id.attributes.value,
  cognitoId: user.cognitoId,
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
    '/register',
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
      
      // First, register the user with Cognito
      const result = await userService.registerUser(payload);
      
      // Then, generate and send OTP for additional verification
      const { otpService } = fastify.diContainer;
      await otpService.generateAndSendOtp(payload.email);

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
        idToken: result.idToken,
        refreshToken: result.refreshToken,
        message: 'Login successful',
      };
    }
  );

  // Define the POST /verify-user endpoint for email verification.
  fastify.post<{
    Body: VerifyUserDTO;
    Reply: SuccessResponseDTO;
  }>(
    '/verify-user',
    {
      schema: {
        body: verifyUserSchema,
        response: {
          200: successResponseSchema,
        },

      },
    },
    async (request, reply) => {
      // Handle email verification logic and return the response.
      const { userName, confirmationCode } = request.body;
      await userService.verifyUser(userName, confirmationCode);
      reply.code(200);
      return {
        message: 'User verified successfully',
        success: true,
      };
    }
  );

  // Define the POST /verify-registration-otp endpoint for OTP verification during registration
  fastify.post<{
    Body: { email: string; otp: string };
    Reply: SuccessResponseDTO;
  }>(
    '/verify-registration-otp',
    {
      schema: {
        body: Type.Object({
          email: Type.String({ format: 'email' }),
          otp: Type.String({ pattern: '^\\d{6}$' }),
        }),
        response: {
          200: successResponseSchema,
        },
      },
    },
    async (request, reply) => {
      // Verify the OTP first
      const { otpService } = fastify.diContainer;
      const otpResult = await otpService.verifyOtp(request.body);
      
      if (!otpResult.isVerified) {
        reply.code(400);
        return {
          message: 'Invalid or expired OTP',
          success: false,
        };
      }

      reply.code(200);
      return {
        message: 'Registration completed successfully. You can now login.',
        success: true,
      };
    }
  );

  // Define the POST /resend-registration-otp endpoint for resending OTP during registration
  fastify.post<{
    Body: { email: string };
    Reply: SuccessResponseDTO;
  }>(
    '/resend-registration-otp',
    {
      schema: {
        body: Type.Object({
          email: Type.String({ format: 'email' }),
        }),
        response: {
          200: successResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { otpService } = fastify.diContainer;
      await otpService.generateAndSendOtp(request.body.email);
      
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