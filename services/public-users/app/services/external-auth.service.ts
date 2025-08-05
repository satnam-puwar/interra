import type { 
  IExternalAuthService, 
  ExternalSignupPayload, 
  ExternalAuthResponse, 
  IGoogleAuthService, 
  IFirebaseAuthService,
  UserRepository 
} from '@domain/interfaces';
import type { User } from '@domain/entities';
import { ValidationError } from '@intterra/errors';
import jwt from 'jsonwebtoken';

export class ExternalAuthService implements IExternalAuthService {
  constructor(
    private readonly userRepo: UserRepository,
    private readonly googleAuthService: IGoogleAuthService,
    private readonly firebaseAuthService: IFirebaseAuthService
  ) { }

  public async processExternalSignup(payload: ExternalSignupPayload): Promise<ExternalAuthResponse> {
    // Validate supported providers
    if (!['google', 'apple', 'microsoft'].includes(payload.provider)) {
      throw new ValidationError('Provider not supported');
    }

    let userProfile: any;
    let email: string;
    let firstName: string;
    let lastName: string;
    let providerId: string;
    let picture: string | null = null;

    // Handle different providers
    if (payload.provider === 'google') {
      // Use existing Google authentication
      const googleProfile = await this.googleAuthService.verifyToken(payload.providerToken);
      console.log(`Google profile verified:`, googleProfile);
      
      userProfile = googleProfile;
      email = googleProfile.email;
      firstName = googleProfile.firstName;
      lastName = googleProfile.lastName;
      providerId = googleProfile.providerId;
      picture = googleProfile.picture ?? null;
    } else if (payload.provider === 'apple') {
      // For Apple, assume the providerToken is a Firebase ID token
      const firebaseProfile = await this.firebaseAuthService.verifyFirebaseToken(payload.providerToken);
      console.log(`Firebase Apple profile verified:`, firebaseProfile);
      
      // Validate that it's actually from Apple
      if (firebaseProfile.provider !== 'apple.com') {
        throw new ValidationError(`Expected Apple provider, got ${firebaseProfile.provider}`);
      }
      
      userProfile = firebaseProfile;
      email = firebaseProfile.email;
      firstName = firebaseProfile.firstName || payload.providerUserData.name.split(' ')[0] || '';
      lastName = firebaseProfile.lastName || payload.providerUserData.name.split(' ').slice(1).join(' ') || '';
      providerId = firebaseProfile.uid;
      picture = firebaseProfile.picture || null;
    } else {
      throw new ValidationError(`Provider ${payload.provider} not implemented yet`);
    }

    // 2. Check if a user with this email already exists
    let user = await this.userRepo.getByEmail(email);

    if (!user) {
      // 3. If user does not exist, create a new user account
      console.log(`Creating new user for email: ${email}`);
      user = await this.userRepo.add({
        providerId: providerId,
        password: "",
        email,
        firstName,
        lastName,
        lastLoginAt: new Date(),
        picture,
      });
    } else {
      // 4. If user exists, update their last login time
      console.log(`User with email ${email} already exists. Logging in.`);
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