import type { IExternalAuthService, ExternalSignupPayload, ExternalAuthResponse, IGoogleAuthService, UserRepository } from '@domain/interfaces';
import type { User } from '@domain/entities';
import { ValidationError } from '@intterra/errors';
import jwt from 'jsonwebtoken';

export class ExternalAuthService implements IExternalAuthService {
  constructor(
    private readonly userRepo: UserRepository,
    private readonly googleAuthService: IGoogleAuthService
  ) { }

  public async processExternalSignup(payload: ExternalSignupPayload): Promise<ExternalAuthResponse> {
    if (payload.provider !== 'google') {
      throw new ValidationError('Provider not supported');
    }

    // 1. Verify the external providers token
    const googleProfile = await this.googleAuthService.verifyToken(payload.providerToken);
    console.log(`Google profile verified:`, googleProfile);


    // 2. Check if a user with this email already exists
    let user = await this.userRepo.getByEmail(googleProfile.email);

    if (!user) {
      // 3. If user does not exist, create a new user account
      console.log(`Creating new user for email: ${googleProfile.email}`);
      user = await this.userRepo.add({
        // The `id` from Google is stored as the `` for consistency
        // with the existing schema, though it's not from.
        providerId: googleProfile?.providerId,
        password: "",
        email: googleProfile.email,
        firstName: googleProfile.firstName,
        lastName: googleProfile.lastName,
        lastLoginAt: new Date(),
        picture: googleProfile.picture ?? null,
      });
    } else {
      // 4. If user exists, update their last login time
      console.log(`User with email ${googleProfile.email} already exists. Logging in.`);
      user.updateLastLogin();
      await this.userRepo.updateById(user?.id?.toString(), {
        lastLoginAt: user.attributes.lastLoginAt ?? null,
      });
    }

    // 5. Generate a local JWT for the user session
    const accessToken = ExternalAuthService.generateLocalJWT(user);

    // 6. Return the response as per the API contract
    return {
      user,
      accessToken,
      redirectUrl: '/view-public-information',
    };
  }

  /**
   * FIX: Made method static because it does not use 'this'.
   */
  private static generateLocalJWT(user: User): string {
    const payload = {
      sub: user.id,
      email: user.email,
    };

    const secret = process.env.JWT_SECRET;

    /**
     * FIX: Explicitly check for null/undefined or empty string to satisfy linter.
     */
    if (secret == null || secret === '') {
      throw new Error('JWT_SECRET environment variable is not set.');
    }

    // The secret and expiry should come from environment variables.
    return jwt.sign(payload, secret, {
      expiresIn: '1d',
    });
  }
}