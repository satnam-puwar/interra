import type { Kysely } from 'kysely';
import type { PublicUsersDB } from '../database/database';
import type { OtpRepository } from '../../domain/interfaces';
import { Otp } from '../../domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';

// Helper function for reconstructing entities (INFRASTRUCTURE LAYER)
function reconstructOtp(otpData: any): Otp {
  // Ensure all required values are properly defined
  if (otpData == null || typeof otpData !== 'object') {
    throw new Error('Invalid OTP data received from database');
  }

  // Handle both camelCase and snake_case field names (depending on what the database/ORM returns)
  const otpCode = otpData.otpCode ?? otpData.otp_code;
  const isUsed = otpData.isUsed !== undefined ? otpData.isUsed : otpData.is_used;
  const expiresAt = otpData.expiresAt ?? otpData.expires_at;
  const createdAt = otpData.createdAt ?? otpData.created_at;
  const updatedAt = otpData.updatedAt ?? otpData.updated_at;

  // Validate required fields
  if (otpCode == null) {
    throw new Error(`Missing otpCode/otp_code in database result`);
  }

  if (isUsed === undefined || isUsed === null) {
    throw new Error(`Missing isUsed/is_used in database result`);
  }
  if (expiresAt == null) {
    throw new Error(`Missing expiresAt/expires_at in database result`);
  }

  return new Otp(
    {
      email: otpData.email,
      otpCode,
      expiresAt: new Date(expiresAt),
      isUsed,
    },
    {
      id: new UUID(otpData.id),
      createdAt: new Date(createdAt ?? new Date()),
      updatedAt: new Date(updatedAt ?? new Date()),
      createdBy: new UUID(otpData.created_by ?? otpData.createdBy ?? otpData.id),
      updatedBy: new UUID(
        otpData.updated_by ??
          otpData.updatedBy ??
          otpData.created_by ??
          otpData.createdBy ??
          otpData.id,
      ),
    },
  );
}

export class PgOtpRepository implements OtpRepository {
  constructor(private readonly db: Kysely<PublicUsersDB>) {}

  // Unified save method (handles both insert and update)
  async save(otp: Otp): Promise<Otp> {
    // Check if OTP exists by checking if it has an ID and database record
    const existingOtp = await this.db
      .selectFrom('public_users.otps')
      .selectAll()
      .where('id', '=', otp.id.attributes.value)
      .executeTakeFirst();

    if (existingOtp) {
      // UPDATE existing OTP
      const updated = await this.db
        .updateTable('public_users.otps')
        .set({
          email: otp.attributes.email,
          otp_code: otp.attributes.otpCode,
          expires_at: otp.attributes.expiresAt.toISOString(),
          is_used: otp.attributes.isUsed,
          updated_at: new Date().toISOString(),
        })
        .where('id', '=', otp.id.attributes.value)
        .returningAll()
        .executeTakeFirstOrThrow();

      return reconstructOtp(updated);
    } else {
      // INSERT new OTP
      const inserted = await this.db
        .insertInto('public_users.otps')
        .values({
          id: otp.id.attributes.value,
          email: otp.attributes.email,
          otp_code: otp.attributes.otpCode,
          expires_at: otp.attributes.expiresAt.toISOString(),
          is_used: otp.attributes.isUsed,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      return reconstructOtp(inserted);
    }
  }

  async findByEmailAndCode(email: string, otpCode: string): Promise<Otp | null> {
    const result = await this.db
      .selectFrom('public_users.otps')
      .selectAll()
      .where('email', '=', email)
      .where('otp_code', '=', otpCode)
      .where('is_used', '=', false)
      .where('expires_at', '>', new Date()) // Use Date object for comparisons
      .orderBy('created_at', 'desc')
      .executeTakeFirst();

    return result ? reconstructOtp(result) : null;
  }

  async findActiveOtpsByEmail(email: string): Promise<Otp[]> {
    const results = await this.db
      .selectFrom('public_users.otps')
      .selectAll()
      .where('email', '=', email)
      .where('is_used', '=', false)
      .where('expires_at', '>', new Date())
      .orderBy('created_at', 'desc')
      .execute();

    return results.map(result => reconstructOtp(result));
  }

  async findById(id: UUID): Promise<Otp | null> {
    const result = await this.db
      .selectFrom('public_users.otps')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .executeTakeFirst();

    return result ? reconstructOtp(result) : null;
  }

  async deleteById(id: UUID): Promise<void> {
    await this.db.deleteFrom('public_users.otps').where('id', '=', id.attributes.value).execute();
  }

  async consumeByEmailAndCode(email: string, otpCode: string): Promise<boolean> {
    // Perform an atomic update: mark is_used = true for a matching OTP that is not used and not expired.
    // Use RETURNING to get the updated row on Postgres and determine whether
    // any row was affected. This avoids relying on driver-specific count
    // helpers that may not be present on the typed query builder.
    const updated = await this.db
      .updateTable('public_users.otps')
      .set({ is_used: true, updated_at: new Date().toISOString() })
      .where('email', '=', email)
      .where('otp_code', '=', otpCode)
      .where('is_used', '=', false)
      .where('expires_at', '>', new Date())
      .returningAll()
      .executeTakeFirst();

    return updated ? true : false;
  }
}
