import type { Otp } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface OtpRepository {
  save(otp: Otp): Promise<Otp>; // Save entity (handles both insert and update)
  findByEmailAndCode(email: string, otpCode: string): Promise<Otp | null>;
  findById(id: UUID): Promise<Otp | null>;
  findActiveOtpsByEmail(email: string): Promise<Otp[]>; // Find all active OTPs for an email
  deleteById(id: UUID): Promise<void>;
}
