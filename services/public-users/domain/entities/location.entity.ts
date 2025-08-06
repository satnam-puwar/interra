export interface Otp {
  id: string;
  email: string;
  otpCode: string;
  expiresAt: Date;
  isUsed: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateOtpData {
  email: string;
  otpCode: string;
  expiresAt: Date;
}
