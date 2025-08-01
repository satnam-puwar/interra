import type { User } from '@domain/entities';
import type {
  CreateUserPayload,
  LoginPayload,
  CognitoLoginResponse,
  IUserService,
  UserRepository,
  IAuthService
} from '@domain/interfaces';
import { NotFoundError, ValidationError, UnauthorizedError } from '@intterra/errors';

// UserService class provides methods for user-related operations such as registration, login, and verification.
export class UserService implements IUserService {

  // Private properties for user repository and authentication service.
  private readonly userRepo: UserRepository;
  private readonly authService: IAuthService;

  // Constructor initializes the UserService with dependencies: userRepo and authService.
  constructor(userRepo: UserRepository, authService: IAuthService) {
    this.userRepo = userRepo;
    this.authService = authService;
  }

  // registerUser: Registers a new user by validating the email, checking for existing users,
  // registering the user with Cognito, and adding the user to the repository.
  async registerUser(payload: CreateUserPayload): Promise<{ user: User; requiresVerification: boolean }> {
    // Validate the email format using a utility method.
    if (!UserService.isValidEmail(payload.email)) {
      throw new ValidationError('Invalid email format');
    }

    // Check if a user with the same email already exists in the repository.
    const existingUser = await this.userRepo.getByEmail(payload.email.toLowerCase());
    if (existingUser) {
      throw new ValidationError('User with this email already exists');
    }

    try {
      // Register the user with Cognito and retrieve the result.
      const cognitoResult = await this.authService.registerWithCognito(
        payload.email,
        payload.password,
        payload.firstName,
        payload.lastName,
        payload.userName,
        payload.address,
        payload.gender,
        Array.isArray(payload.agencies) ? payload.agencies : [payload.agencies],
      );

      // Add the new user to the repository and return the user.
      const newUser = await this.userRepo.add({
        cognitoId: cognitoResult.cognitoId,
        email: payload.email.toLowerCase(),
        firstName: payload.firstName.trim(),
        lastName: payload.lastName.trim(),
        lastLoginAt: null,
      });

      return {
        user: newUser,
        requiresVerification: cognitoResult.requiresVerification,
      };
    } catch (error) {
      // Handle errors related to existing users or other registration issues.
      if (error instanceof Error && error.message.includes('already exists')) {
        throw new ValidationError('User with this email or username already exists');
      }
      throw error;
    }
  }

  // loginUser: Authenticates the user using Cognito, retrieves the user profile from the repository,
  // updates the last login timestamp, and returns authentication tokens.
  async loginUser(payload: LoginPayload): Promise<CognitoLoginResponse> {
    try {
      // Authenticate the user with Cognito and retrieve the response.
      const cognitoResponse = await this.authService.loginWithCognito(
        payload.email,
        payload.password
      );

      // Retrieve the user profile from the repository using Cognito ID.
      const user = await this.userRepo.getByCognitoId(cognitoResponse.cognitoUser.cognitoId);
      if (!user) {
        throw new NotFoundError('User profile not found');
      }

      // Check if the user's account is active.
      if (!user.isActive) {
        throw new UnauthorizedError('Account is deactivated');
      }

      // Update the user's last login timestamp and save it in the repository.
      user.updateLastLogin();
      await this.userRepo.updateByCognitoId(user.cognitoId, {
        lastLoginAt: user.attributes.lastLoginAt ?? null,
      });

      // Return the user profile along with authentication tokens.
      return {
        user,
        accessToken: cognitoResponse.accessToken,
        idToken: cognitoResponse.idToken,
        refreshToken: cognitoResponse.refreshToken,
      };
    } catch (error) {
      // Handle errors related to email verification or other login issues.
      if (error instanceof Error && error.message.includes('verify your email')) {
        throw new UnauthorizedError('Please verify your email before logging in');
      }
      throw error;
    }
  }

  // verifyUser: Verifies the user's account using a confirmation code via Cognito.
  async verifyUser(userName: string, confirmationCode: string): Promise<void> {
    // Call the authentication service to verify the user with Cognito.
    await this.authService.verifyUserWithCognito(userName, confirmationCode);
  }

  // isValidEmail: A private static utility method to validate email format using a regular expression.
  private static isValidEmail(email: string): boolean {
    // Use a regular expression to check if the email format is valid.
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }
}