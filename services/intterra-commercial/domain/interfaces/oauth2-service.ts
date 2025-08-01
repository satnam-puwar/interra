import type { UUID } from "@intterra/shared-domain/value-objects";

export interface CodePayload {
  code: string;
}

export interface AppTokenPayload {
  sessionId: string;
  userId?: UUID;
  email?: string;
  externalAuthUserId: string;
  isSystemApplicationUser: boolean;
  iat: number;
}

export interface Oaauth2Response {
  authId: string;
  phoneNumber: string;
  email: string;
  userName: string;
}

export interface AuthUrlResponseData {
  authUrl: string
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

export interface DecodeToken {
  idToken: string
}

export interface ExchangeCodeResponseData {
  accessToken: string;
  email: string;
  userId: string;
}

export interface Oauth2CreatePayload {
  email: string,
  password: string,
  firstName: string,
  lastName: string
}

export interface Oauth2CreateResponse {
  authId: string;
  email: string;
}


export interface IOauth2Service {
  externalAuthUrl(): Promise<AuthUrlResponseData>
  handleCallback(payload: CodePayload): Promise<ExchangeCodeResponseData>;
  externalAuthUserCreate(payload: Oauth2CreatePayload): Promise<Oauth2CreateResponse>;
  // verifyMfaCode(userId: string, code: string): Promise<ExchangeCodeResponseData>;
}
