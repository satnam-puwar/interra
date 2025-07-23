
export interface FusionAuthUser {
  fusionauthId: string;
  email: string;
  phoneNumber: string;
  username: string;
}

export interface FusionAuthResponse {
  sub: string;
  email: string;
  phone_number: string;
  preferred_username: string;
}

export interface AuthUrlResponse {
  authUrl: string;
}

export interface ExchangeCodeResponse {
  accessToken: string;
  idToken: string;
  userId: string;
  scope: string;
  tokenType: string;
}

export interface FusionAuthIntterraUserData {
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

export interface FusionAuthUserCreatePayloadData {
  email: string,
  password: string,
  firstName: string,
  lastName: string
}

export interface FusionAuthUserCreateResponseData {
  fusionAuthId: string;
  email: string;
}

export interface IFusionAuthService {

  getUserInfo(accessToken : any): Promise<FusionAuthResponse>;
  getAuthUrl(state : any): Promise<AuthUrlResponse>
  exchangeCodeForTokens(code : any): Promise<ExchangeCodeResponse>;
  decodeIdToken(idToken :any): Promise <FusionAuthIntterraUserData>;
  createIntteraUser(payload : FusionAuthUserCreatePayloadData) :Promise <FusionAuthUserCreateResponseData>;

}

