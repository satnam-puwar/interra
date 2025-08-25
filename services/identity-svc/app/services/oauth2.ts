import type {
  CodePayload,
  IOauth2Service,
  IOauth2Repository,
  AuthUrlResponseData,
  IUserRepository,
  ExchangeCodeResponseData,
  Oauth2CreatePayload,
  Oauth2CreateResponse,
  ITenantRepository,
} from '@domain/interfaces';
import jwt from 'jsonwebtoken';
import { ConfigurationError, ForbiddenError, NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { AppTokenPayload } from '@intterra/http';

export class ExternalAuthUserService implements IOauth2Service {
  private readonly authRepo: IOauth2Repository;
  private readonly userRepo: IUserRepository;
  private readonly tenantRepo: ITenantRepository;
  private readonly jwtSecret: string;

  constructor(
    authRepo: IOauth2Repository,
    userRepo: IUserRepository,
    tenantRepo: ITenantRepository,
  ) {
    this.tenantRepo = tenantRepo;
    this.authRepo = authRepo;
    this.userRepo = userRepo;
    if (process.env['JWT-SECRET'] === undefined) {
      throw new ConfigurationError('JWT-SECRET environment variable is not set');
    }
    this.jwtSecret = process.env['JWT-SECRET'];
  }

  async externalAuthUrl(): Promise<AuthUrlResponseData> {
    const state = new UUID().attributes.value;
    const externalauthResponse = await this.authRepo.getAuthUrl(state);
    return {
      authUrl: externalauthResponse.authUrl,
    };
  }

  async handleCallback(payload: CodePayload): Promise<ExchangeCodeResponseData> {
    try {
      const externalauthResponse = await this.authRepo.exchangeCodeForTokens(payload.code);

      const externalAuthUser = await this.authRepo.decodeIdToken(externalauthResponse.idToken);

      const user = await this.userRepo.getByAuthId(new UUID(externalAuthUser.sub));

      if (!user) {
        throw new NotFoundError('User profile not found');
      }
      if (!user.attributes.isActive) {
        throw new ForbiddenError('Account is deactivated');
      }

      // Create session
      const sessionId = new UUID().attributes.value;

      // Generate app token
      const appToken = this.generateAppToken({
        sessionId,
        userId: user.id.attributes.value,
        externalAuthUserId: externalAuthUser.sub,
        email: externalAuthUser.email,
        iat: Math.floor(Date.now() / 1000),
        tenantId: user.attributes.tenantId.attributes.value,
      });
      const tenant = await this.tenantRepo.getById(
        new UUID(user.attributes.tenantId.attributes.value),
      );
      let appUrl = '';
      if (tenant?.attributes.name === process.env['TENANT-TYPE']) {
        appUrl = process.env['ADMIN-URL'] ?? '';
      } else {
        appUrl = process.env['AGENCY-URL'] ?? '';
      }
      return {
        accessToken: appToken,
        email: user.attributes.email,
        userId: user.id.attributes.value,
        appUrl,
      };
    } catch (error) {
      throw error;
    }
  }

  async externalAuthUserCreate(payload: Oauth2CreatePayload): Promise<Oauth2CreateResponse> {
    const externalauthResponse = await this.authRepo.createAuthExternalUser(payload);

    return {
      authId: externalauthResponse.authId,
      email: externalauthResponse.email,
    };
  }

  // Generate app token (JWT)
  private generateAppToken(payload: AppTokenPayload): string {
    return jwt.sign(payload, this.jwtSecret, { expiresIn: '8h' });
  }
}
