import type {
  UserActivate2FaRequest,
  User2FaRequest,
  UserDeactivate2FaRequest,
  User2FaPayload,
  Send2FaCodeResponse,
  Activate2FaResponse,
} from '@domain/interfaces/user-2fa-service';
import { getExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';
import type { ExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';
import type { IUser2FaRepository } from '@domain/interfaces/user-2fa-repo';
import type { IdentityDatabase } from '@infrastructure/database/database';
import type { Kysely } from 'kysely';
import { BadValueError, NotFoundError } from '@intterra/errors';

export class PgUser2FaRepo implements IUser2FaRepository {
  private readonly config: ExternalauthConfig;
  private readonly _client: Kysely<IdentityDatabase>;
  constructor(client: Kysely<IdentityDatabase>) {
    this.config = getExternalauthConfig();
    this._client = client;
  }

  /**
   * Sends a 2FA verification code to the user or generates TOTP secret for authenticator
   *
   * For email method: Sends a verification code to the user's email
   * For authenticator method: Generates and returns a TOTP secret for QR code generation
   *
   * @param body - Request containing tenant ID, user ID, method, and optional email
   * @returns Response with success message and optional TOTP secret for authenticator method
   * @throws {BadValueError} When user ID is missing or email validation fails
   * @throws {NotFoundError} When user is not found in the database
   */
  async send2FaCode(body: User2FaRequest): Promise<Send2FaCodeResponse> {
    // For authenticator method, generate and return secret (no code sent)
    if (body.method === 'authenticator') {
      const secret = await this.generateTotpSecret(body.tenantId.attributes.value);

      const response: Send2FaCodeResponse = {
        message: 'TOTP secret generated. Use the secret to set up your authenticator app.',
        secret: secret.secret,
        secretBase32Encoded: secret.secretBase32Encoded,
      };
      return response;
    }

    // Email method validations
    if (body.userId === null || body.userId === undefined) {
      throw new BadValueError('User ID is required');
    }

    if (body.method === 'email') {
      if (body.email === undefined || body.email === null || body.email.trim() === '') {
        throw new BadValueError('Email is required for email method');
      }
    }

    const userData = await this._client
      .selectFrom('identity.users')
      .select(['authId'])
      .where('id', '=', body.userId.attributes.value)
      .executeTakeFirst();
    if (userData === undefined) {
      throw new NotFoundError('User not found');
    }
    const response = await fetch(`${this.config.baseUrl}/api/two-factor/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FusionAuth-TenantId': body.tenantId.attributes.value,
        Authorization: this.config.apiKey ?? '',
      },
      body: JSON.stringify({
        userId: userData.authId,
        method: body.method,
        email: body.email,
      }),
    });

    if (!response.ok) {
      const statusText = response.statusText || `${response.status}`;
      throw new Error(`Failed to send 2FA code: ${response.status} ${statusText}`);
    }
    return {
      message: '2FA code sent successfully. Please check your email.',
    };
  }

  /**
   * Generates a TOTP secret from FusionAuth for authenticator setup
   *
   * @private
   * @param tenantId - The tenant ID for the request
   * @returns Object containing the secret and its base32 encoded version
   * @throws {Error} When FusionAuth API call fails or returns invalid data
   */
  private async generateTotpSecret(tenantId: string): Promise<{ secret: string; secretBase32Encoded: string }> {
    const response = await fetch(`${this.config.baseUrl}/api/two-factor/secret`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-FusionAuth-TenantId': tenantId,
        Authorization: this.config.apiKey ?? '',
      },
    });

    if (!response.ok) {
      throw new Error('Failed to generate TOTP secret');
    }

    const data = await response.json();

    // Validate that FusionAuth returned the expected fields
    if (typeof data.secret !== 'string' || typeof data.secretBase32Encoded !== 'string') {
      throw new Error('Authentication provider did not return expected secret fields');
    }

    return {
      secret: data.secret,
      secretBase32Encoded: data.secretBase32Encoded,
    };
  }

  /**
   * Activates 2FA for a user with the provided method
   *
   * Validates the verification code and enables 2FA in both FusionAuth and local database.
   * For email method, requires email parameter.
   * For authenticator method, requires secret from send2FaCode.
   *
   * @param body - Request containing tenant ID, user ID, method, code, and method-specific fields
   * @returns Response confirming 2FA activation
   * @throws {BadValueError} When required fields are missing or invalid
   * @throws {NotFoundError} When user is not found
   * @throws {Error} When FusionAuth API call fails or database update fails
   */
  async activate2Fa(body: UserActivate2FaRequest): Promise<Activate2FaResponse> {
    // Validate user ID
    if (body.userId === null || body.userId === undefined) {
      throw new BadValueError('User ID is required');
    }

    // Validate required fields based on method
    if (body.method === 'email') {
      if (body.email === undefined || body.email === null || body.email.trim() === '') {
        throw new BadValueError('Email is required for email method');
      }
    }

    if (body.method === 'authenticator') {
      if (body.secret === undefined || body.secret === null || body.secret.trim() === '') {
        throw new BadValueError('Secret is required for authenticator method. Call send-code first to get the secret.');
      }
    }

    let fusionAuthActivated = false;

    const userData = await this._client
      .selectFrom('identity.users')
      .select(['authId'])
      .where('id', '=', body.userId.attributes.value)
      .executeTakeFirst();
    if (userData === undefined) {
      throw new NotFoundError('User not found');
    }
    try {
      const payload: User2FaPayload = {
        method: body.method,
        code: body.code,
        ...(body.method === 'email' && { email: body.email }),
        ...(body.method === 'authenticator' && { secret: body.secret }),
      };

      const response = await fetch(`${this.config.baseUrl}/api/user/two-factor/${userData.authId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FusionAuth-TenantId': body.tenantId.attributes.value,
          Authorization: this.config.apiKey ?? '',
        },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        throw new Error('Failed to activate 2FA');
      }
      fusionAuthActivated = true;
      await this._client
        .updateTable('identity.users')
        .set({ twoFactorEnabled: true })
        .set({ twoFactorMethod: body.method })
        .where('authId', '=', userData.authId)
        .execute();
      const result = (await response.json()) as Activate2FaResponse;
      return result;
    } catch (error) {
      if (fusionAuthActivated) {
        await this._client
          .updateTable('identity.users')
          .set({ twoFactorEnabled: false })
          .set({ twoFactorMethod: 'email' })
          .where('authId', '=', userData.authId)
          .execute();
      }
      // Re-throw the original error if it's already a known error type
      if (error instanceof BadValueError || error instanceof NotFoundError) {
        throw error;
      }
      throw new Error('Failed to activate 2FA');
    }
  }

  /**
   * Deactivates 2FA for a user with the provided method
   *
   * Validates the verification code and disables the specified 2FA method in both
   * FusionAuth and local database. If deactivation succeeds in FusionAuth but fails
   * in the database, it attempts to rollback the database state.
   *
   * @param body - Request containing tenant ID, user ID, method, and verification code
   * @returns Success message confirming 2FA deactivation
   * @throws {BadValueError} When user ID is missing, 2FA is not enabled, or method is not enabled
   * @throws {NotFoundError} When user is not found
   * @throws {Error} When FusionAuth API call fails or database update fails
   */
  async deactivate2Fa(body: UserDeactivate2FaRequest): Promise<string> {
    let fusionAuthDeactivated = false;
    if (body.userId === null || body.userId === undefined) {
      throw new BadValueError('User ID is required');
    }
    const userData = await this._client
      .selectFrom('identity.users')
      .select(['authId'])
      .where('id', '=', body.userId.attributes.value)
      .executeTakeFirst();
    if (userData === undefined) {
      throw new NotFoundError('User not found');
    }
    try {
      const userDataExternal = await fetch(`${this.config.baseUrl}/api/user/${userData.authId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-FusionAuth-TenantId': body.tenantId.attributes.value,
          Authorization: this.config.apiKey ?? '',
        },
      });

      if (!userDataExternal.ok) {
        throw new NotFoundError('User not found in FusionAuth');
      }

      const user = await userDataExternal.json();
      if (user.user.twoFactor === undefined) {
        throw new BadValueError('2FA is not enabled for this user');
      }
      if (user.user.twoFactor.methods.length === 0) {
        throw new BadValueError('2FA is not enabled for this user');
      }
      const methodId = user.user.twoFactor.methods.find(
        (m: { id: string; method: string }) => m.method === body.method,
      )?.id;

      if (methodId === undefined || methodId === null) {
        throw new BadValueError(`Requested 2FA method "${body.method}" is not enabled for this user`);
      }

      const response = await fetch(`${this.config.baseUrl}/api/user/two-factor/${userData.authId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-FusionAuth-TenantId': body.tenantId.attributes.value,
          Authorization: this.config.apiKey ?? '',
        },
        body: JSON.stringify({
          code: body.code,
          methodId: methodId,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to deactivate 2FA');
      }
      fusionAuthDeactivated = true;

      await this._client
        .updateTable('identity.users')
        .set({ twoFactorEnabled: false })
        .set({ twoFactorMethod: body.method })
        .where('authId', '=', userData.authId)
        .execute();

      return '2Fa deactivated successfully';
    } catch (error) {
      if (fusionAuthDeactivated) {
        await this._client
          .updateTable('identity.users')
          .set({ twoFactorEnabled: false })
          .set({ twoFactorMethod: body.method })
          .where('authId', '=', userData.authId)
          .execute();
      }
      // Re-throw the original error if it's already a known error type
      if (error instanceof BadValueError || error instanceof NotFoundError) {
        throw error;
      }
      throw new Error('Failed to deactivate 2FA');
    }
  }
}
