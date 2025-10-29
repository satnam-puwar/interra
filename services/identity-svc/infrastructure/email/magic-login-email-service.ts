import type { IMagicLoginEmailService } from '@domain/interfaces/magic-login-email-service';
import { ConfigurationError, UnauthorizedError } from '@intterra/errors';
import { getExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';

/**
 * Implementation of magic login email service using external auth API.
 */
export class MagicLoginEmailService implements IMagicLoginEmailService {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly magicLoginTemplateId: string;

  constructor() {
    const config = getExternalauthConfig();

    // Validate API key
    if (typeof config.apiKey !== 'string' || config.apiKey.trim() === '') {
      throw new UnauthorizedError('API key is not configured or is invalid');
    }

    // Validate magic login template ID
    if (
      config.magicLoginTemplateId == null ||
      (typeof config.magicLoginTemplateId === 'string' && config.magicLoginTemplateId.trim() === '')
    ) {
      throw new ConfigurationError('Magic login template ID is not configured');
    }

    this.baseUrl = config.baseUrl;
    this.apiKey = config.apiKey;
    this.magicLoginTemplateId = config.magicLoginTemplateId;
  }

  async sendMagicLoginEmail(authId: string, firstName: string, lastName: string): Promise<void> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: this.apiKey,
    };

    try {
      await fetch(`${this.baseUrl}/api/email/send/${this.magicLoginTemplateId}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          userIds: [authId],
          requestData: {
            firstName,
            lastName,
          },
        }),
      });
    } catch (error) {
      // Log error but don't throw - email sending should not block user creation
      console.error('Error sending magic login email:', error);
    }
  }
}
