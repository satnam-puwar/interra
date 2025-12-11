import type {
  AuthUrlResponseData,
  CodePayload,
  ExchangeCodeResponseData,
  ForgetPasswordPayload,
  IOauth2Repository,
  IOauth2Service,
  IUserRepository,
  Oauth2CreatePayload,
  Oauth2CreateResponse,
} from '@domain/interfaces';
import { ConfigurationError, ForbiddenError, NotFoundError } from '@intterra/errors';
import { logEvent } from '@intterra/event-log';
import type { AppTokenPayloadDTO } from '@intterra/http';
import type { IMessagePublisher } from '@intterra/message-bus';
import { UUID } from '@intterra/shared-domain/value-objects';
import jwt from 'jsonwebtoken';
import { SERVICE_NAME } from 'service-name';

type SSOLoginEvent = {
  userId: string;
  email: string;
  tenantId: string;
  externalAuthUserId: string;
  timestamp: string;
};

export class ExternalAuthUserService implements IOauth2Service {
  private readonly authRepo: IOauth2Repository;
  private readonly userRepo: IUserRepository;
  private readonly jwtSecret: string;
  private readonly eventLogPublisher: IMessagePublisher;

  constructor(authRepo: IOauth2Repository, userRepo: IUserRepository, eventLogPublisher: IMessagePublisher) {
    this.authRepo = authRepo;
    this.userRepo = userRepo;
    this.eventLogPublisher = eventLogPublisher;
    const jwtSecret = process.env.JWT_SECRET?.trim();
    if (jwtSecret === undefined || jwtSecret === '') {
      throw new ConfigurationError('JWT_SECRET environment variable is not set');
    }
    this.jwtSecret = jwtSecret;
  }

  async externalAuthUrl(stateType: string): Promise<AuthUrlResponseData> {
    const state = stateType;
    const externalauthResponse = await this.authRepo.getAuthUrl(state);
    return {
      authUrl: externalauthResponse.authUrl,
    };
  }

  getLogoutUrl(): string {
    return this.authRepo.getLogoutUrl();
  }

  async handleCallback(payload: CodePayload): Promise<ExchangeCodeResponseData> {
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
      roles: user.roles.map(r => r.attributes.name),
    });

    const appUrl = payload.state;

    // TODO - when this is converted to a use-case we can just pull
    // the EventContext directly from the Ctx object and it will
    // be pre-populated with the full context object from the fastify request
    // publish event
    await logEvent({
      publisher: this.eventLogPublisher,
      ctx: {
        service: SERVICE_NAME,
        userId: user.id,
        tenantId: user.attributes.tenantId,
        occurredAt: new Date().toISOString(),
      },
      eventType: 'sso.login',
      eventData: <SSOLoginEvent>{
        userId: user.id.attributes.value,
        email: externalAuthUser.email,
        tenantId: user.attributes.tenantId.attributes.value,
        externalAuthUserId: externalAuthUser.sub,
        timestamp: new Date().toISOString(),
      },
    });

    return {
      accessToken: appToken,
      email: user.attributes.email,
      userId: user.id.attributes.value,
      appUrl,
    };
  }

  async externalAuthUserCreate(payload: Oauth2CreatePayload): Promise<Oauth2CreateResponse> {
    const externalauthResponse = await this.authRepo.createAuthExternalUser({
      email: payload.email,
      password: payload.password,
      firstName: payload.firstName,
      lastName: payload.lastName,
      tenantId: payload.tenantId.attributes.value,
    });

    return {
      authId: externalauthResponse.authId,
      email: externalauthResponse.email,
    };
  }

  async sendForgotPasswordLink(payload: ForgetPasswordPayload): Promise<void> {
    await this.authRepo.sendForgotPasswordUrl(payload);
  }

  // Generate app token (JWT)
  private generateAppToken(payload: AppTokenPayloadDTO): string {
    return jwt.sign(payload, this.jwtSecret, { expiresIn: '8h' });
  }
}
