export interface VerifyGuestEmailTemplateData {
  email: string;
  link: string;
}

export interface VerificationEmailTemplate {
  subject: string;
  html: string;
}

export class VerifyGuestEmailTemplate {
  static create(data: VerifyGuestEmailTemplateData): VerificationEmailTemplate {
    const subject = 'Verify your Intterra email address';

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
        <h2 style="color: #333;">Verify your email</h2>
        <p>Thanks for getting started with Intterra. Please confirm that <strong>${data.email}</strong> is your email address by clicking the button below:</p>
        <div style="text-align: center; margin: 20px 0;">
          <a href="${data.link}" style="display: inline-block; padding: 12px 24px; background-color: #28a745; color: white; text-decoration: none; border-radius: 5px; font-weight: bold;">Verify Email</a>
        </div>
        <p style="color: #666; font-size: 14px;">Or copy and paste this link into your browser:</p>
        <p style="color: #007bff; word-break: break-all;">${data.link}</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;" />
        <p style="color: #999; font-size: 12px;">If you didn\'t request this, you can safely ignore this email.</p>
      </div>
    `;

    return { subject, html };
  }
}
