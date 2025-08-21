import type { IEmailService, SendEmailPayload } from '@domain/interfaces';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
// import { promises as fs } from "fs";
// import path from "path";
export class EmailService implements IEmailService {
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
    const { to, subject, templateName } = payload;
    const html = await this.getTemplateString(templateName);
    const mailOptions = {
      from: process.env['NODEMAILER-EMAIL'],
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

  async getTemplateString(templateName: string): Promise<string> {
    //For temprory want to remove lint issue
    await Promise.resolve();
    void this;
    // const templatePath = path.join(__dirname, "templates", `${templateName}.html`);

    //   try {
    // Try reading the template file from templates folder
    //     const fileContent = await fs.readFile(templatePath, "utf8");
    //     return fileContent;
    //   } catch (error) {
    // If file not found, return fallback
    if (templateName === 'staff-registered') {
      return `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8" />
          <title>Staff Registration Successful</title>
          <style>
            body { font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px; }
            .container { background: #fff; padding: 20px; border-radius: 8px; max-width: 500px; margin: auto; }
            h1 { color: #4CAF50; }
            p { font-size: 16px; }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>Registration Successful</h1>
            <p>Dear Staff Member,</p>
            <p>Your account has been successfully registered. You can now log in and start using the system.</p>
            <p>Thank you,<br>Team</p>
          </div>
        </body>
        </html>
      `;
    }
    return '';
    // throw error; // rethrow if it's another type of error
    //   }
  }
}
