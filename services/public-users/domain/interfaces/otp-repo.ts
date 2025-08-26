import type { Otp } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface OtpRepository {
  save(otp: Otp): Promise<Otp>; // Save entity (handles both insert and update)
  findByEmailAndCode(email: string, otpCode: string): Promise<Otp | null>;
  findById(id: UUID): Promise<Otp | null>;
  findActiveOtpsByEmail(email: string): Promise<Otp[]>; // Find all active OTPs for an email
  deleteById(id: UUID): Promise<void>;
  /**
   * Atomically consume an OTP by email and code. Should mark the OTP as used
   * (e.g., is_used = true) only if it is currently unused and not expired.
   * Returns true if a row was affected (OTP consumed), false otherwise.
   */
  consumeByEmailAndCode(email: string, otpCode: string): Promise<boolean>;
}
