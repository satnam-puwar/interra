export interface SendEmailPayload {
  to: string;
  subject: string;
  text?: string;
  html: string;
}

export interface IEmailService {
  sendEmail(payload: SendEmailPayload): Promise<void>;
}
