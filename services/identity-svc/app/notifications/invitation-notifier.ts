import type { IEmailService } from '@domain/interfaces/email-service';
import {
  InvitationGuestTemplate,
  type InvitationGuestTemplateData,
} from '../../infrastructure/email/templates/invitation-guest.template';
import { VerifyGuestEmailTemplate } from '../../infrastructure/email/templates/verify-guest-email';

export class InvitationNotifier {
  constructor(private readonly emailService: IEmailService) {}

  async sendGuestInvitation(templateData: InvitationGuestTemplateData): Promise<void> {
    const emailTemplate = InvitationGuestTemplate.create(templateData);

    await this.emailService.sendEmail({
      to: templateData.email,
      subject: emailTemplate.subject,
      html: emailTemplate.html,
    });
  }

  async sendGuestUserEmailVerification(data: { email: string; link: string }): Promise<void> {
    const emailTemplate = VerifyGuestEmailTemplate.create(data);

    await this.emailService.sendEmail({
      to: data.email,
      subject: emailTemplate.subject,
      html: emailTemplate.html,
    });
  }
}
