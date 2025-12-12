import type { IEmailService } from '@domain/interfaces/email-service';

export interface WelcomeUserTemplateData {
  email: string;
  username: string;
  firstName: string;
  lastName: string;
}

export class WelcomeNotifier {
  constructor(private readonly emailService: IEmailService) {}

  async sendWelcomeEmails(users: WelcomeUserTemplateData[]): Promise<void> {
    const emailPromises = users.map(async user => await this.sendWelcomeEmail(user));
    await Promise.allSettled(emailPromises);
  }

  private static escapeHtml(unsafe: string): string {
    return unsafe
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  private async sendWelcomeEmail(user: WelcomeUserTemplateData): Promise<void> {
    const subject = 'Welcome to the Platform';
    const html = WelcomeNotifier.generateWelcomeEmailHTML(user);

    await this.emailService.sendEmail({
      to: user.email,
      subject,
      html,
    });
  }

  private static generateWelcomeEmailHTML(user: WelcomeUserTemplateData): string {
    const firstName = this.escapeHtml(user.firstName);
    const lastName = this.escapeHtml(user.lastName);
    const username = this.escapeHtml(user.username);
    const email = this.escapeHtml(user.email);

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Welcome</title>
        </head>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
          <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
            <h1 style="color: #2c3e50;">Welcome, ${firstName}!</h1>
            <p>Hi ${firstName} ${lastName},</p>
            <p>Your account has been successfully created. Here are your account details:</p>
            <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
              <p><strong>Username:</strong> ${username}</p>
              <p><strong>Email:</strong> ${email}</p>
            </div>
            <p>You can now log in to access the platform.</p>
            <p>If you have any questions, please don't hesitate to contact support.</p>
            <p>Best regards,<br>The Platform Team</p>
          </div>
        </body>
      </html>
    `;
  }
}
