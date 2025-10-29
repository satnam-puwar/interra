import type { IMagicLoginEmailService } from '@domain/interfaces/magic-login-email-service';
import { ConfigurationError, UnprocessableEntityError } from '@intterra/errors';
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
      throw new ConfigurationError('API key is not configured or is invalid');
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
      const response = await fetch(`${this.baseUrl}/api/email/send/${this.magicLoginTemplateId}`, {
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

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unable to read response');
        console.error(
          `Magic login email send failed for authId ${authId}: HTTP ${response.status} - ${errorText}`,
        );
        throw new UnprocessableEntityError('Failed to send magic login email');
      }
    } catch (error) {
      // Re-throw if it's already one of our custom error types
      if (error instanceof ConfigurationError) {
        throw error;
      }
      // For other errors (network issues, etc.), log and wrap
      console.error(`Error sending magic login email`, error);
      throw new UnprocessableEntityError('Failed to send magic login email');
    }
  }
}
