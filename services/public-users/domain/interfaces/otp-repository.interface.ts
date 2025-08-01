import type { Otp, CreateOtpData } from '@domain/entities';

export interface OtpRepository {
  create(data: CreateOtpData): Promise<Otp>;
  findByEmailAndCode(email: string, otpCode: string): Promise<Otp | null>;
  markAsUsed(id: string): Promise<void>;
}
