import type {
  CodePayload,
  AppTokenPayload,
  FusionAuthUserResponse,
  IFusionAuthUserService,
  IFusionAuthService,
  AuthUrlResponseData,
  IntterraAdminRepository,
  ExchangeCodeResponseData
} from '@domain/interfaces';
import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';
import { NotFoundError, UnauthorizedError } from '@intterra/errors';


export class FusionAuthUserService implements IFusionAuthUserService {

  private readonly authService: IFusionAuthService;
  private readonly intterraAdminRepo : IntterraAdminRepository;
  private readonly jwtSecret: string;


  constructor(authService: IFusionAuthService, intterraAdminRepo : IntterraAdminRepository) {
    this.authService = authService;
    this.intterraAdminRepo = intterraAdminRepo;
    this.jwtSecret = process.env.JWT_SECRET ?? '';
  }



  async fusionAuthUser(payload: CodePayload): Promise<FusionAuthUserResponse> {
    try {

      const fusionauthResponse = await this.authService.getUserInfo(
        payload.code,
      );


      return {
        fusionAuthId: fusionauthResponse.sub,
        phoneNumber: fusionauthResponse.phone_number,
        email: fusionauthResponse.email,
        userName: fusionauthResponse.preferred_username,
      };
    } catch (error) {
      throw error;
    }
  }

  async fusionAuthUrl(): Promise<AuthUrlResponseData> {
    try {

      const state = uuidv4();
      const fusionauthResponse = await this.authService.getAuthUrl(state);
      return {
        authUrl: fusionauthResponse.authUrl
      };
    } catch (error) {
      throw error;
    }
  }

  async handleCallback(payload: CodePayload): Promise<ExchangeCodeResponseData> {
    try {

      const fusionauthResponse = await this.authService.exchangeCodeForTokens(
        payload.code,
      );


      const fusionAuthUser = await this.authService.decodeIdToken(fusionauthResponse.idToken);

      const user = await this.intterraAdminRepo.getByFusionAuthUserId(fusionAuthUser.sub);

      if (!user) {
        throw new NotFoundError('User profile not found');
      }

      // Check if the user's account is active.
      if (!user.active) {
        throw new UnauthorizedError('Account is deactivated');
      }

      // Create session
      const sessionId = uuidv4();
      // Generate app token
      const appToken = this.generateAppToken({
        sessionId,
        adminId: user.id.attributes.value,
        fusionAuthUserId: fusionAuthUser.sub,
        email: fusionAuthUser.email,
        adminLevel: user.attributes.adminLevel,
        iat: Math.floor(Date.now() / 1000),
      });
      // return Promise.resolve(fusionauthResponse)
      return {
        accessToken: appToken,
        email: user.email,
        userId: user.id.attributes.value
      };
    } catch (error) {
      throw error;
    }
  }

  // Generate app token (JWT)
  private generateAppToken(payload: AppTokenPayload): string {
    return jwt.sign(payload, this.jwtSecret, { expiresIn: '8h' });
  }


}