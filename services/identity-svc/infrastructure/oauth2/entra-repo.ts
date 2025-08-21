import type { EntraAuthConfig } from './entra-config';
import { getEntraAuthConfig } from './entra-config';
import { UnauthorizedError } from '@intterra/errors';

export class EntraRepository {
  private readonly config: EntraAuthConfig;

  constructor() {
    this.config = getEntraAuthConfig();
  }

  /**
   * Get Microsoft Graph API access token using client credentials
   */
  private async getAccessToken(): Promise<string> {
    try {
      const url = `https://login.microsoftonline.com/${this.config.tenantId}/oauth2/v2.0/token`;

      const params = new URLSearchParams();
      params.append('client_id', this.config.clientId);
      params.append('client_secret', this.config.clientSecret);
      params.append('scope', 'https://graph.microsoft.com/.default');
      params.append('grant_type', 'client_credentials');

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });

      if (!response.ok) {
        throw new UnauthorizedError(`Failed to get access token: ${response.statusText}`);
      }

      const data = await response.json();
      return data.access_token;
    } catch {
      throw new UnauthorizedError('Failed to retrieve Microsoft Graph access token');
    }
  }

  /**
   * Check if a user exists in Microsoft Entra ID by email
   */
  async checkUserByEmail(email: string): Promise<{ exists: boolean; email?: string; id?: string }> {
    try {
      const token = await this.getAccessToken();
      const filter = encodeURIComponent(`mail eq '${email}' or userPrincipalName eq '${email}'`);
      const url = `${this.config.graphBaseUrl}/users?$filter=${filter}`;

      // console.log('Graph query URL →', url);

      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const responseBody = await response.text(); // Get raw body for debugging
      // console.log('Graph response body →', responseBody);

      if (response.status === 403) {
        throw new UnauthorizedError(
          'Forbidden: Missing required Graph API permissions (User.Read.All or Directory.Read.All).',
        );
      }

      if (!response.ok) {
        throw new UnauthorizedError(
          `Microsoft Graph API error: ${response.status} - ${responseBody}`,
        );
      }

      const data = JSON.parse(responseBody);
      if (data.value === undefined || data.value === null || data.value.length === 0) {
        return { exists: false };
      }

      const [user] = data.value;
      return {
        exists: true,
        email: user.mail ?? user.userPrincipalName,
        id: user.id,
      };
    } catch (err) {
      if (err instanceof UnauthorizedError) throw err;
      throw new UnauthorizedError('Failed to check user in Microsoft Entra ID');
    }
  }
}
