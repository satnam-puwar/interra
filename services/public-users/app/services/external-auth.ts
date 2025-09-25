import type {
  IExternalAuthService,
  ExternalSignupPayload,
  ExternalAuthResponse,
  IGoogleAuthService,
  IFirebaseAuthService,
  IUserRepository,
  TokenStore,
  Tokens,
  TokenPayload,
} from '@domain/interfaces';
import { User } from '@domain/entities';
import { ValidationError } from '@intterra/errors';
import jwt from 'jsonwebtoken';

export class ExternalAuthService implements IExternalAuthService {
  constructor(
    private readonly userRepo: IUserRepository,
    private readonly googleAuthService: IGoogleAuthService,
    private readonly firebaseAuthService: IFirebaseAuthService,
    private readonly tokenStore: TokenStore,
  ) {}

  public async processExternalSignup(
    payload: ExternalSignupPayload,
  ): Promise<ExternalAuthResponse> {
    // Validate supported providers
    if (!['google', 'apple'].includes(payload.provider)) {
      throw new ValidationError('Provider not supported');
    }

    let email: string = '';
    let firstName: string = '';
    let lastName: string = '';
    let providerId: string = '';
    let picture: string | null = null;

    // Handle different providers
    if (payload.provider === 'google') {
      // Use existing Google authentication
      const googleProfile = await this.googleAuthService.verifyToken(payload.providerToken);

      // Use object destructuring for Google profile

      const {
        email: googleEmail,
        firstName: googleFirstName,
        lastName: googleLastName,
        providerId: googleProviderId,
        picture: googlePicture,
      } = googleProfile;

      email = googleEmail;
      firstName = googleFirstName;
      lastName = googleLastName;
      providerId = googleProviderId;
      picture = googlePicture ?? null;
    } else if (payload.provider === 'apple') {
      // For Apple, assume the providerToken is a Firebase ID token
      const firebaseProfile = await this.firebaseAuthService.verifyFirebaseToken(
        payload.providerToken,
      );

      // Validate that it's actually from Apple
      if (firebaseProfile.provider !== 'apple.com') {
        throw new ValidationError(`Expected Apple provider, got ${firebaseProfile.provider}`);
      }

      // Use object destructuring for Firebase profile
      const {
        email: appleEmail,
        firstName: appleFirstName,
        lastName: appleLastName,
        uid: appleProviderId,
        picture: applePicture,
      } = firebaseProfile;

      email = appleEmail;
      firstName = appleFirstName ?? payload.providerUserData?.name?.split(' ')[0] ?? '';
      lastName =
        appleLastName ?? payload.providerUserData?.name?.split(' ').slice(1).join(' ') ?? '';

      providerId = appleProviderId;
      picture = applePicture ?? null;
    } else {
      throw new ValidationError(`Provider ${payload.provider} not implemented yet`);
    }

    // 2. Check if a user with this email already exists
    let user = await this.userRepo.getByEmail(email);

    if (!user) {
      // 3. If user does not exist, create a new user account
      user = await this.userRepo.save(
        User.create({
          providerId: providerId,
          password: '', // TODO: do we even need this? Thought we were going passwordless
          email,
          firstName,
          lastName,
          lastLoginAt: new Date(),
          picture,
        }),
      );
      /**
       * TODO: Replace this with an actual createdBy uuid
       * We may also not need this for public since there isn't an admin creating a user
       * It's only users registering themselves
       */
    } else {
      // 4. If user exists, update their last login time
      user.updateLastLogin();
      await this.userRepo.save(user);
    }

    // 5. Generate access and refresh tokens for the user session
    const tokens = await this.generateTokens(user);

    // 6. Return the response as per the API contract
    return {
      user,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      redirectUrl: '/view-public-information',
    };
  }

  private async generateTokens(user: User): Promise<Tokens> {
    const payload: TokenPayload = {
      userId: user.id.attributes.value, // Use UUID value for token payload
      email: user.email,
    };

    // Use hyphenated env key only (project convention).
    const secret = process.env['JWT-SECRET'];

    // Explicitly check for null/undefined or empty string to satisfy linter.
    if (secret == null || secret === '') {
      throw new Error('JWT-SECRET environment variable is not set.');
    }

    // Access token (short-lived)
    const accessToken = jwt.sign(payload, secret, {
      expiresIn: '15m',
      algorithm: 'HS256',
    });

    // Refresh token (long-lived)
    const refreshToken = jwt.sign(
      payload,
      secret,
      { expiresIn: '7d', algorithm: 'HS256' }, // 7 days
    );

    // Store refresh token with 7 day expiry using injected tokenStore
    if (user.id == null || user.id.attributes.value === '') {
      throw new Error('User ID is required');
    }

    // Calculate TTL from tokens expiration
    const refreshTokenTTL = ExternalAuthService.calculateTokenTTL(refreshToken);
    const accessTokenTTL = ExternalAuthService.calculateTokenTTL(accessToken);
    
    // Store both tokens in the cache
    await this.tokenStore.storeRefreshToken(
      refreshToken,
      user.id.attributes.value,
      refreshTokenTTL,
    );
    await this.tokenStore.storeAccessToken(
      accessToken,
      user.id.attributes.value,
      accessTokenTTL,
    );

    return {
      accessToken,
      refreshToken,
    };
  }

  // Calculate TTL (time to live) in seconds from JWT token expiration
  private static calculateTokenTTL(token: string): number {
    try {
      const decoded = jwt.decode(token) as { exp?: number };

      if (decoded == null || typeof decoded.exp !== 'number') {
        throw new Error('Invalid token: missing expiration');
      }

      const now = Math.floor(Date.now() / 1000);
      return Math.max(0, decoded.exp - now);
    } catch (error) {
      throw new Error(`Failed to calculate token TTL: ${String(error)}`);
    }
  }
}
