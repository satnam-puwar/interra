import type { IEmailService } from '@domain/interfaces/email-service';
import {
  InvitationGuestTemplate,
  type InvitationGuestTemplateData,
} from '../../infrastructure/email/templates/invitation-guest.template';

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
}
