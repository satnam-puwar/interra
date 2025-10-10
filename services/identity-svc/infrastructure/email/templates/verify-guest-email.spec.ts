import { describe, it, expect } from 'vitest';
import { VerifyGuestEmailTemplate } from './verify-guest-email';

describe('VerifyGuestEmailTemplate', () => {
  describe('create', () => {
    it('should create email template with correct subject', () => {
      const templateData = {
        email: 'test@example.com',
        link: 'https://example.com/verify/token123',
        linkExpiresAt: new Date('2024-12-31T23:59:59.000Z'),
      };

      const result = VerifyGuestEmailTemplate.create(templateData);

      expect(result.subject).toBe('Verify your Intterra email address');
    });

    it('should include verification link and email in HTML content', () => {
      const templateData = {
        email: 'user@domain.co',
        link: 'https://example.com/verify/tokenABC',
      };

      const result = VerifyGuestEmailTemplate.create(templateData);

      expect(result.html).toContain(templateData.link);
      expect(result.html).toContain('href="https://example.com/verify/tokenABC"');
      expect(result.html).toContain('user@domain.co');
    });

    it('should include expiration date when provided', () => {
      const templateData = {
        email: 'test@example.com',
        link: 'https://example.com/verify/token123',
        linkExpiresAt: new Date('2024-12-31T23:59:59.000Z'),
      };

      const result = VerifyGuestEmailTemplate.create(templateData);

      expect(result.html).toContain(templateData.linkExpiresAt.toLocaleString());
    });

    it('should create well-formed HTML', () => {
      const templateData = {
        email: 'test@example.com',
        link: 'http://localhost:3000/verify/abc123',
      };

      const result = VerifyGuestEmailTemplate.create(templateData);

      expect(result.html).toContain('<div');
      expect(result.html).toContain('<h2');
      expect(result.html).toContain('<a href=');
      expect(result.html).toContain('</div>');
    });
  });
});
