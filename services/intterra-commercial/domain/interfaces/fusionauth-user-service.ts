
export interface CodePayload {
  code: string;
}

export interface AppTokenPayload {
  sessionId: string;
  userId?: string;
  adminId?: string;
  email?: string;
  fusionAuthUserId: string;
  adminLevel: string;
  iat: number;
}

export interface FusionAuthUserResponse {
  fusionAuthId: string;
  phoneNumber: string;
  email: string;
  userName: string;
}

export interface AuthUrlResponseData {
  authUrl: string
}

export interface FusionAuthUserData {
  sub: string;
  email: string;
  emailVerified: boolean;
  giveName?: string;
  familyName?: string;
  preferredUsername?: string;
  iat: number;
  exp: number;
  iss: string;
  aud: string;
}

export interface DecodeToken {
  idToken: string
}

export interface ExchangeCodeResponseData {
  accessToken: string;
  email: string;
  userId: string;
}

export interface FusionAuthUserCreatePayload {
  email: string,
  password: string,
  firstName: string,
  lastName: string
}

export interface FusionAuthUserCreateResponse {
  fusionAuthId: string;
  email: string;
}


export interface IFusionAuthUserService {
  fusionAuthUser(payload: CodePayload): Promise<FusionAuthUserResponse>;
  fusionAuthUrl(): Promise<AuthUrlResponseData>
  handleCallback(payload: CodePayload): Promise<ExchangeCodeResponseData>;
  fusionAuthUserCreate(payload: FusionAuthUserCreatePayload): Promise<FusionAuthUserCreateResponse>;
}
