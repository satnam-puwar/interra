import type {
  CodePayload,
  AppTokenPayload,
  IOauth2Service,
  IOauth2Repository,
  AuthUrlResponseData,
  IUserRepository,
  ExchangeCodeResponseData,
  Oauth2CreatePayload,
  Oauth2CreateResponse
} from '@domain/interfaces';
import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';
import { CommonError } from '@intterra/errors';
import { getUUIDValue } from '@intterra/shared-domain/value-objects';
// import { generateMfaCode, sendMfaEmail, sendMfaSms } from '@infrastructure/communication/mfa-utils';

import { getUUIDValue } from '@intterra/shared-domain/value-objects';


export class ExternalAuthUserService implements IOauth2Service {

  private readonly authRepo: IOauth2Repository;
  private readonly userRepo: IUserRepository;
  private readonly jwtSecret: string;


  constructor(authRepo: IOauth2Repository, userRepo : IUserRepository) {
    this.authRepo = authRepo;
    this.userRepo = userRepo;
    this.jwtSecret = process.env.JWT_SECRET ?? '';
  }




  async externalAuthUrl(): Promise<AuthUrlResponseData> {
    try {

      const state = uuidv4();
      const externalauthResponse = await this.authRepo.getAuthUrl(state);
      return {
        authUrl: externalauthResponse.authUrl
      };
    } catch (error) {
      throw error;
    }
  }

  async handleCallback(payload: CodePayload): Promise<ExchangeCodeResponseData> {
    try {
      const externalauthResponse = await this.authRepo.exchangeCodeForTokens(
        payload.code,
      );

      const externalAuthUser = await this.authRepo.decodeIdToken(externalauthResponse.idToken);


      const user = await this.userRepo.getByAuthId(externalAuthUser.sub);
      if (!user) {
        // throw new NotFoundError('User profile not found');
        throw new CommonError(`User profile not found`, 404);
      }
      if (!user.isActive) {
        throw new CommonError(`Account is deactivated`, 403);
      }

      // mfa is implemented when we get the azure cred than uncomment the code and email and sms.
      // MFA implemntatn
      // const mfaCode = generateMfaCode() // 6-digit code
      // const mfaExpires = Date.now() + 5 * 60 * 1000; // 5 min

      // if(user.mfaEnable){
      //   if (user.mfaName === 'sms') await sendMfaSms(user.mfaName, mfaCode);
      //   else if (user.mfaName === 'email') await sendMfaEmail(user.mfaName, mfaCode);
      //   else throw new CommonError(`No phone or email found for MFA`, 400);

      //   await this.userRepo.storeMfaCode(user.id, mfaCode, mfaExpires);
      // }

      // return {
      //   accessToken: '', // wait for verify
      //   email: user.email,
      //   userId: user.id,
      //   mfaRequired: true,
      // };

      // Create session
      const sessionId = uuidv4();

      const userUUID = getUUIDValue(user.id);
      // Generate app token
      const appToken = this.generateAppToken({
        sessionId,
        userId: user.id,
        externalAuthUserId: externalAuthUser.sub,
        email: externalAuthUser.email,
        isSystemApplicationUser: user.isSystemApplicationUser,
        iat: Math.floor(Date.now() / 1000),
      });
      return {
        accessToken: appToken,
        email: user.email,
        userId: userUUID
      };
    } catch (error) {
      throw error;
    }
  }

  async externalAuthUserCreate(payload: Oauth2CreatePayload): Promise<Oauth2CreateResponse> {
    try {

      const externalauthResponse = await this.authRepo.createAuthExternalUser(payload);


      return {
        authId: externalauthResponse.authId,
        email: externalauthResponse.email,
      };
    } catch (error) {
      throw error;
    }
  }

  // async verifyMfaCode(userId: string, code: string): Promise<ExchangeCodeResponseData> {
  //   const mfaRecord = await this.userRepo.getMfaCode(userId);

  //   if (!mfaRecord || mfaRecord.code !== code || Date.now() > mfaRecord.expiresAt) {
  //     throw new CommonError('Invalid or expired MFA code', 401);
  //   }

  //   const user = await this.userRepo.getById(userId);
  //   if (!user) throw new CommonError(`User profile not found`, 404);

  //   const sessionId = uuidv4();
  //   const appToken = this.generateAppToken({
  //     sessionId,
  //     userId: user.id,
  //     externalAuthUserId: user.externalAuthId,
  //     email: user.email,
  //     isSystemApplicationUser: user.isSystemApplicationUser,
  //     iat: Math.floor(Date.now() / 1000),
  //   });

  //   // 🧹 Cleanup MFA code after success
  //   await this.userRepo.clearMfaCode(userId);

  //   return {
  //     accessToken: appToken,
  //     email: user.email,
  //     userId: user.id,
  //   };
  // }

  // Generate app token (JWT)
  private generateAppToken(payload: AppTokenPayload): string {
    return jwt.sign(payload, this.jwtSecret, { expiresIn: '8h' });
  }



}