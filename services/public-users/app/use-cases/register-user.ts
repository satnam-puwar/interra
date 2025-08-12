import type { User } from '@domain/entities';
import type { 
  IUserService, 
  IOtpService
} from '@domain/interfaces';

export interface RegisterUserRequest {
  email: string;
}

export interface RegisterUserResponse {
  user: User;
  requiresVerification: boolean;
  message: string;
}

/**
 * RegisterUser Use Case
 * 
 * Orchestrates the complete user registration process:
 * 1. Register the user via UserService
 * 2. Generate and send OTP for email verification
 * 3. Return coordinated response
 * 
 * This keeps business orchestration logic out of HTTP routes
 * and provides a clean interface for the registration process.
 */
export class RegisterUserUseCase {
  constructor(
    private readonly userService: IUserService,
    private readonly otpService: IOtpService
  ) {}

  async execute(request: RegisterUserRequest): Promise<RegisterUserResponse> {
    const { email } = request;

    // Step 1: Register the user
    const registrationResult = await this.userService.registerUser({ email });

    // Step 2: If this is a new user requiring verification, send OTP
    if (registrationResult.requiresVerification) {
      await this.otpService.generateAndSendOtp({
        email: email,
        requestedBy: registrationResult.user.id, // Use the registered user's ID for audit
      });

      return {
        user: registrationResult.user,
        requiresVerification: true,
        message: 'Registration successful. Please check your email for OTP verification code.',
      };
    }

    // Step 3: Handle existing user case
    return {
      user: registrationResult.user,
      requiresVerification: false,
      message: 'User already exists. Please login or request a new OTP if needed.',
    };
  }
}
