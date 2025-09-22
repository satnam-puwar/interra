import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { InvitationNotifier } from './invitation-notifier';
import type { IEmailService } from '@domain/interfaces/email-service';

describe('InvitationNotifier', () => {
  let invitationNotifier: InvitationNotifier;
  let mockEmailService: MockedObject<IEmailService>;

  beforeEach(() => {
    mockEmailService = {
      sendEmail: vi.fn(),
    } as MockedObject<IEmailService>;

    invitationNotifier = new InvitationNotifier(mockEmailService);
  });

  describe('sendGuestInvitation', () => {
    it('should send guest invitation email with correct template data', async () => {
      const templateData = {
        email: 'test@example.com',
        link: 'https://example.com/invite/token123',
        linkExpiresAt: new Date('2024-12-31T23:59:59.000Z'),
      };

      mockEmailService.sendEmail.mockResolvedValueOnce();

      await invitationNotifier.sendGuestInvitation(templateData);

      expect(mockEmailService.sendEmail).toHaveBeenCalledTimes(1);
      expect(mockEmailService.sendEmail).toHaveBeenCalledWith({
        to: 'test@example.com',
        subject: 'Your Intterra Guest Account Invitation',
        html: expect.stringContaining('Intterra Guest Account Invitation'),
      });
    });

    it('should include invitation link in email HTML', async () => {
      const templateData = {
        email: 'test@example.com',
        link: 'https://example.com/invite/token123',
        linkExpiresAt: new Date('2024-12-31T23:59:59.000Z'),
      };

      mockEmailService.sendEmail.mockResolvedValueOnce();

      await invitationNotifier.sendGuestInvitation(templateData);

      const [emailCall] = mockEmailService.sendEmail.mock.calls;
      expect(emailCall[0].html).toContain(templateData.link);
    });

    it('should include expiration date in email HTML', async () => {
      const templateData = {
        email: 'test@example.com',
        link: 'https://example.com/invite/token123',
        linkExpiresAt: new Date('2024-12-31T23:59:59.000Z'),
      };

      mockEmailService.sendEmail.mockResolvedValueOnce();

      await invitationNotifier.sendGuestInvitation(templateData);

      const [emailCall] = mockEmailService.sendEmail.mock.calls;
      expect(emailCall[0].html).toContain(templateData.linkExpiresAt.toLocaleString());
    });

    it('should propagate email service errors', async () => {
      const templateData = {
        email: 'test@example.com',
        link: 'https://example.com/invite/token123',
        linkExpiresAt: new Date('2024-12-31T23:59:59.000Z'),
      };

      const emailError = new Error('Email service unavailable');
      mockEmailService.sendEmail.mockRejectedValueOnce(emailError);

      await expect(invitationNotifier.sendGuestInvitation(templateData)).rejects.toThrow(
        emailError,
      );
    });
  });
});
