import { describe, it, expect } from 'vitest';
import { InvitationGuestTemplate } from './invitation-guest.template';

describe('InvitationGuestTemplate', () => {
  describe('create', () => {
    it('should create email template with correct subject', () => {
      const templateData = {
        email: 'test@example.com',
        link: 'https://example.com/invite/token123',
        linkExpiresAt: new Date('2024-12-31T23:59:59.000Z'),
      };

      const result = InvitationGuestTemplate.create(templateData);

      expect(result.subject).toBe('Your Intterra Guest Account Invitation');
    });

    it('should include invitation link in HTML content', () => {
      const templateData = {
        email: 'test@example.com',
        link: 'https://example.com/invite/token123',
        linkExpiresAt: new Date('2024-12-31T23:59:59.000Z'),
      };

      const result = InvitationGuestTemplate.create(templateData);

      expect(result.html).toContain(templateData.link);
      expect(result.html).toContain('href="https://example.com/invite/token123"');
    });

    it('should include expiration date in HTML content', () => {
      const templateData = {
        email: 'test@example.com',
        link: 'https://example.com/invite/token123',
        linkExpiresAt: new Date('2024-12-31T23:59:59.000Z'),
      };

      const result = InvitationGuestTemplate.create(templateData);

      expect(result.html).toContain(templateData.linkExpiresAt.toLocaleString());
    });

    it('should include standard invitation content', () => {
      const templateData = {
        email: 'test@example.com',
        link: 'https://example.com/invite/token123',
        linkExpiresAt: new Date('2024-12-31T23:59:59.000Z'),
      };

      const result = InvitationGuestTemplate.create(templateData);

      expect(result.html).toContain('Intterra Guest Account Invitation');
      expect(result.html).toContain('You have been invited to access Intterra as a guest user');
      expect(result.html).toContain('Accept Invitation');
    });

    it('should create well-formed HTML', () => {
      const templateData = {
        email: 'test@example.com',
        link: 'https://example.com/invite/token123',
        linkExpiresAt: new Date('2024-12-31T23:59:59.000Z'),
      };

      const result = InvitationGuestTemplate.create(templateData);

      expect(result.html).toContain('<div');
      expect(result.html).toContain('<h2');
      expect(result.html).toContain('<a href=');
      expect(result.html).toContain('</div>');
    });

    it('should handle different link formats', () => {
      const templateData = {
        email: 'user@domain.co.uk',
        link: 'http://localhost:3000/guest-invite/abc123def456',
        linkExpiresAt: new Date('2024-01-15T12:30:00.000Z'),
      };

      const result = InvitationGuestTemplate.create(templateData);

      expect(result.html).toContain('http://localhost:3000/guest-invite/abc123def456');
    });
  });
});
