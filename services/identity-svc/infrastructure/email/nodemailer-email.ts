import type { IEmailService, SendEmailPayload } from '@domain/interfaces';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export class NodemailerEmailService implements IEmailService {
  private readonly transporter: Transporter;
  private readonly fromEmail: string;

  constructor(service: string, email: string, password: string) {
    if (
      service == null ||
      service === '' ||
      email == null ||
      email === '' ||
      password == null ||
      password === ''
    ) {
      throw new Error('Nodemailer configuration parameters are required.');
    }

    this.fromEmail = email;
    this.transporter = nodemailer.createTransport({
      service,
      auth: {
        user: email,
        pass: password,
      },
    });
  }

  async sendEmail(payload: SendEmailPayload): Promise<void> {
    const { to, subject, html } = payload;

    const mailOptions = {
      from: this.fromEmail,
      to,
      subject,
      html,
    };

    try {
      await this.transporter.sendMail(mailOptions);
    } catch (error) {
      console.error('Email send error:', error instanceof Error ? error.message : 'Unknown error');
      throw new Error('Failed to send email.', { cause: error });
    }
  }
}
