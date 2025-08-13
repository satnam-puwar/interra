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
  isValid: boolean;
}

export interface IOtpService {
  generateAndSendOtp(payload: GenerateOtpPayload): Promise<void>;
  verifyOtp(payload: VerifyOtpPayload): Promise<VerifyOtpResponse>;
}
