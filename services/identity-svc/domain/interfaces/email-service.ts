export interface SendEmailPayload {
  to: string;
  subject: string;
  text?: string;
  templateName: string;
}

export interface IEmailService {
  sendEmail(payload: SendEmailPayload): Promise<void>;
  getTemplateString(templateName: string): Promise<string>;
}
