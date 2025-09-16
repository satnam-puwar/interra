export interface CodePayload {
  code: string;
  state: string;
}

export interface AuthUrlResponseData {
  authUrl: string;
}

export interface Oauth2Data {
  sub: string;
  email: string;
  emailVerified: boolean;
  givenName?: string;
  familyName?: string;
  preferredUsername?: string;
  iat: number;
  exp: number;
  iss: string;
  aud: string;
}

export interface ExchangeCodeResponseData {
  accessToken: string;
  email: string;
  userId: string;
  appUrl: string;
}

export interface Oauth2CreatePayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface Oauth2CreateResponse {
  authId: string;
  email: string;
}

export interface ForgetPasswordPayload {
  email: string;
}

export interface ForgetPasswordResponse {
  message: string;
  url?: string;
}

export interface IOauth2Service {
  externalAuthUrl(sate: string): Promise<AuthUrlResponseData>;
  handleCallback(payload: CodePayload): Promise<ExchangeCodeResponseData>;
  externalAuthUserCreate(payload: Oauth2CreatePayload): Promise<Oauth2CreateResponse>;
  sendForgotPasswordLink(payload: ForgetPasswordPayload): Promise<ForgetPasswordResponse>;
}
