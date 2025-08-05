import type { Kysely } from 'kysely';
import type { PublicUsersDB } from '../database/database';
import type { OtpRepository } from '../../domain/interfaces';
import type { Otp, CreateOtpData } from '../../domain/entities';

export class PgOtpRepository implements OtpRepository {
  constructor(private readonly db: Kysely<PublicUsersDB>) {}

  async create(data: CreateOtpData): Promise<Otp> {
    const result = await this.db
      .insertInto('public_users.otps')
      .values({
        email: data.email,
        otp_code: data.otpCode,
        expires_at: data.expiresAt.toISOString(), // Use ISO string for inserts
        is_used: false,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return PgOtpRepository.mapToOtp(result);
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

    return result ? PgOtpRepository.mapToOtp(result) : null;
  }

  async markAsUsed(id: string): Promise<void> {
    await this.db
      .updateTable('public_users.otps')
      .set({ is_used: true, updated_at: new Date().toISOString() }) // Use ISO string for updates
      .where('id', '=', id)
      .execute();
  }

  private static mapToOtp(row: any): Otp {
    return {
      id: row.id,
      email: row.email,
      otpCode: row.otp_code,
      expiresAt: new Date(row.expires_at), // Ensure this is converted back to a Date
      isUsed: row.is_used,
      createdAt: new Date(row.created_at), // Ensure this is converted back to a Date
      updatedAt: new Date(row.updated_at), // Ensure this is converted back to a Date
    };
  }
}
