import type { ExternalauthConfig } from './oauth2-config';
import { getExternalauthConfig } from './oauth2-config';
import { UnauthorizedError } from '@intterra/errors';
export class EntraRepository {
  private readonly config: ExternalauthConfig;

  constructor() {
    this.config = getExternalauthConfig();
  }

  /**
   * Check if a user exists in Microsoft Entra ID by email
   */
  async checkUserByEmail(email: string): Promise<{
    exists: boolean;
    email?: string;
    id?: string;
    firstname?: string;
    lastname?: string;
    middlename?: string;
    username?: string;
  }> {
    try {
      console.log('Checking user in Entra:', email);
      const url = `${this.config.baseUrl}/api/user?email=${encodeURIComponent(email)}`;

      const response = await fetch(url, {
        headers: { Authorization: this.config.apiKey ?? '' },
      });

      const responseBody = await response.text(); // raw body for debugging

      if (response.status === 404) {
        return { exists: false };
      }

      if (!response.ok) {
        throw new UnauthorizedError(`FusionAuth API error: ${response.status} - ${responseBody}`);
      }

      const data = JSON.parse(responseBody);

      if (data.user === undefined || data.user === null) {
        return { exists: false };
      }

      // Use username from API, or create one from email if not provided
      const username = data.user.username ?? data.user.email?.split('@')[0] ?? data.user.email;

      return {
        exists: true,
        email: data.user.email,
        firstname: data.user.firstName,
        lastname: data.user.lastName,
        middlename: data.user.middleName ?? '',
        id: data.user.id,
        username,
      };
    } catch (err: unknown) {
      if (err instanceof UnauthorizedError) throw err;
      throw new UnauthorizedError('Failed to check user in FusionAuth');
    }
  }
}
