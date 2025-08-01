import type { IOtpService, VerifyOtpPayload, VerifyOtpResponse, OtpRepository, IEmailService } from '@domain/interfaces';
import { ValidationError } from '@intterra/errors';
import crypto from 'crypto';

export class OtpService implements IOtpService {
  private readonly OTP_LENGTH = 6;
  private readonly OTP_EXPIRY_MINUTES = 10;

  constructor(
    private readonly otpRepo: OtpRepository,
    private readonly emailService: IEmailService,
  ) {}

  async generateAndSendOtp(email: string): Promise<void> {
    const otpCode = crypto.randomInt(10 ** (this.OTP_LENGTH - 1), 10 ** this.OTP_LENGTH - 1).toString();
    const expiresAt = new Date(Date.now() + this.OTP_EXPIRY_MINUTES * 60 * 1000);

    await this.otpRepo.create({ email, otpCode, expiresAt });
    await this.sendOtpEmail(email, otpCode);
  }

  async verifyOtp(payload: VerifyOtpPayload): Promise<VerifyOtpResponse> {
    const { email, otp } = payload;

    if (!email || !otp) {
      throw new ValidationError('Email and OTP are required.');
    }

    const otpRecord = await this.otpRepo.findByEmailAndCode(email, otp);

    if (!otpRecord) {
      throw new ValidationError('Invalid or expired OTP.');
    }

    await this.otpRepo.markAsUsed(otpRecord.id);

    return {
      message: 'OTP verified successfully. You may now complete registration.',
      isVerified: true,
    };
  }

  private async sendOtpEmail(email: string, otpCode: string): Promise<void> {
    const subject = 'Your Intterra Registration OTP';
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
        <h2>Intterra Registration Verification</h2>
        <p>Your One-Time Password (OTP) is:</p>
        <h1 style="font-size: 32px; letter-spacing: 3px;">${otpCode}</h1>
        <p>This OTP will expire in ${this.OTP_EXPIRY_MINUTES} minutes.</p>
      </div>
    `;

    await this.emailService.sendEmail({
      to: email,
      subject,
      html: htmlContent,
    });
  }
}
