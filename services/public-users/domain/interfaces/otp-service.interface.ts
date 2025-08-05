export interface VerifyOtpPayload {
  email: string;
  otp: string;
}

export interface VerifyOtpResponse {
  accessToken: string;
}

export interface IOtpService {
  generateAndSendOtp(email: string): Promise<void>;
  verifyOtp(payload: VerifyOtpPayload): Promise<VerifyOtpResponse>;
}
