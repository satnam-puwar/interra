export interface SendEmailPayload {
  to: string;
  subject: string;
  text?: string;
  templateName: string;
}
