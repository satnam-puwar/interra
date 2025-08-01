import type { IEmailService, SendEmailPayload } from '@domain/interfaces';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export class NodemailerEmailService implements IEmailService {
  private transporter: Transporter;

  constructor() {
    const service = process.env.NODEMAILER_SERVICE;
    const email = process.env.NODEMAILER_EMAIL;
    const password = process.env.NODEMAILER_PASSWORD;
    console.log(`Using service: ${service}, email: ${email}`);
    

    if (!service || !email || !password) {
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
      from: process.env.NODEMAILER_EMAIL,
      to,
      subject,
      html,
    };

    try {
      await this.transporter.sendMail(mailOptions);
      console.log(`Email sent to ${to}`);
    } catch (error) {
      console.error('Error sending email:', error);
      throw new Error('Failed to send email.');
    }
  }
}
