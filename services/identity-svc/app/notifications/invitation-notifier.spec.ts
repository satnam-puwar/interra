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

      await expect(invitationNotifier.sendGuestInvitation(templateData)).rejects.toThrow(emailError);
    });
  });

  describe('sendGuestUserEmailVerification', () => {
    it('should send verification email with correct subject and html', async () => {
      const data = { email: 'verify@example.com', link: 'https://example.com/verify/token-xyz' };

      mockEmailService.sendEmail.mockResolvedValueOnce();

      await invitationNotifier.sendGuestUserEmailVerification(data);

      expect(mockEmailService.sendEmail).toHaveBeenCalledTimes(1);
      expect(mockEmailService.sendEmail).toHaveBeenCalledWith({
        to: data.email,
        subject: 'Verify your Intterra email address',
        html: expect.any(String),
      });
    });

    it('should include email and link in verification email HTML', async () => {
      const data = { email: 'verify@example.com', link: 'https://example.com/verify/token-xyz' };

      mockEmailService.sendEmail.mockResolvedValueOnce();

      await invitationNotifier.sendGuestUserEmailVerification(data);

      const [[payload]] = mockEmailService.sendEmail.mock.calls;

      expect(payload.html).toContain(data.email);
      expect(payload.html).toContain(data.link);
    });

    it('should propagate errors from email service for verification email', async () => {
      const data = { email: 'verify@example.com', link: 'https://example.com/verify/token-xyz' };
      const err = new Error('SMTP failed');
      mockEmailService.sendEmail.mockRejectedValueOnce(err);

      await expect(invitationNotifier.sendGuestUserEmailVerification(data)).rejects.toThrow(err);
    });
  });
});
