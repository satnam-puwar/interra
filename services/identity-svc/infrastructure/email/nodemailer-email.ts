import type { IEmailService, SendEmailPayload } from '@domain/interfaces';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export class NodemailerEmailService implements IEmailService {
  private readonly transporter: Transporter;

  constructor() {
    const service = process.env['NODEMAILER-SERVICE'];
    const email = process.env['NODEMAILER-EMAIL'];
    const password = process.env['NODEMAILER-PASSWORD'];

    if (
      service == null ||
      service === '' ||
      email == null ||
      email === '' ||
      password == null ||
      password === ''
    ) {
      throw new Error('Nodemailer environment variables are not set.');
    }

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
      from: process.env['NODEMAILER-EMAIL'], // Use the email from environment variables
      to,
      subject,
      html,
    };

    try {
      await this.transporter.sendMail(mailOptions);
    } catch (error) {
      throw new Error('Failed to send email.', { cause: error });
    }
  }
}
