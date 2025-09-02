import type { Kysely, Selectable } from 'kysely';
import type { PublicUsersDB } from '../database/database';
import type { OtpRepository } from '../../domain/interfaces';
import { Otp } from '../../domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';

// Helper function for reconstructing entities (INFRASTRUCTURE LAYER)
function reconstructOtp(otpData: Selectable<PublicUsersDB['public_users.otps']>): Otp {
  return new Otp(
    {
      email: otpData.email,
      otpCode: otpData.otpCode,
      expiresAt: new Date(otpData.expiresAt),
      isUsed: otpData.isUsed,
    },
    {
      id: new UUID(otpData.id),
      createdAt: new Date(otpData.createdAt ?? new Date()),
      updatedAt: new Date(otpData.updatedAt ?? new Date()),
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
          otpCode: otp.attributes.otpCode,
          expiresAt: otp.attributes.expiresAt.toISOString(),
          isUsed: otp.attributes.isUsed,
          updatedAt: new Date(),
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
          otpCode: otp.attributes.otpCode,
          expiresAt: otp.attributes.expiresAt.toISOString(),
          isUsed: otp.attributes.isUsed,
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
      .where('otpCode', '=', otpCode)
      .where('isUsed', '=', false)
      .where('expiresAt', '>', new Date()) // Use Date object for comparisons
      .orderBy('createdAt', 'desc')
      .executeTakeFirst();

    return result ? reconstructOtp(result) : null;
  }

  async findActiveOtpsByEmail(email: string): Promise<Otp[]> {
    const results = await this.db
      .selectFrom('public_users.otps')
      .selectAll()
      .where('email', '=', email)
      .where('isUsed', '=', false)
      .where('expiresAt', '>', new Date())
      .orderBy('createdAt', 'desc')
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
      .set({ isUsed: true, updatedAt: new Date() })
      .where('email', '=', email)
      .where('otpCode', '=', otpCode)
      .where('isUsed', '=', false)
      .where('expiresAt', '>', new Date())
      .returningAll()
      .executeTakeFirst();

    return updated ? true : false;
  }
}
