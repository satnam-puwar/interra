import type { UUID } from '@intterra/shared-domain/value-objects';

export interface GenerateOtpPayload {
  email: string;
  requestedBy?: UUID; // For audit purposes
}

export interface VerifyOtpPayload {
  email: string;
  otpCode: string;
  requestedBy?: UUID; // For audit purposes
}

export interface VerifyOtpResponse {
  accessToken: string;
  refreshToken: string;
  isValid: boolean;
}

export interface IOtpService {
  generateAndSendOtp(payload: GenerateOtpPayload): Promise<void>;
  verifyOtp(payload: VerifyOtpPayload): Promise<VerifyOtpResponse>;
  /**
   * Verify an OTP for a given email (used for email-change flows).
   * Marks the OTP as used when valid and returns true, false otherwise.
   */
  verifyOtpForEmail(email: string, otpCode: string): Promise<boolean>;
}
