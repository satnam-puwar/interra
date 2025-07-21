

export interface UserInfoDTO {
    code: string;
}

export interface UserInfoResponseDTO {
    fusionAuthId: string;
    phoneNumber: string;
    email: string;
    userName: string;
}

export interface AuthUrlDTO {
    authUrl: string;
}

export interface ExchangeCodeResponseDTO {
    accessToken: string;
    email: string;
    userId: string;
}