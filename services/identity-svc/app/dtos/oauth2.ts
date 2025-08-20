// import type { UUID } from "@intterra/shared-domain/value-objects";

export interface UserInfoDTO {
  code: string;
}

export interface UserInfoResponseDTO {
  authId: string;
  phoneNumber: string;
  email: string;
  username: string;
}

export interface AuthUrlDTO {
  authUrl: string;
}

export interface ExchangeCodeResponseDTO {
  accessToken: string;
  email: string;
  userId: string;
}
