export interface VerifyOtpPayload {
  email: string;
  otp: string;
}

export interface VerifyOtpResponse {
  message: string;
  isVerified: boolean;
}

export interface IOtpService {
  generateAndSendOtp(email: string): Promise<void>;
  verifyOtp(payload: VerifyOtpPayload): Promise<VerifyOtpResponse>;
}
