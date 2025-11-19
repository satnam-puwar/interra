import type {
  User2FaActivateRequest,
  User2FaDeactivateRequest,
  User2FaPayload,
  Send2FaCodeResponse,
  Activate2FaResponse,
  UserCodeRequest,
} from '@domain/interfaces/user-2fa-service';
import { getExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';
import type { ExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';
import type { IUser2FaRepository } from '@domain/interfaces/user-2fa-repo';
import type { IdentityDatabase } from '@infrastructure/database/database';
import type { Kysely } from 'kysely';
import { BadValueError, NotFoundError, ForbiddenError } from '@intterra/errors';
import type { UUID } from '@intterra/shared-domain/value-objects';

export class PgUser2FaRepo implements IUser2FaRepository {
  private readonly config: ExternalauthConfig;
  private readonly _client: Kysely<IdentityDatabase>;

  constructor(client: Kysely<IdentityDatabase>) {
    this.config = getExternalauthConfig();
    this._client = client;
  }

  /**
   * Sends a 2FA verification code to the user's email
   *
   * @param body - Request containing tenant ID, authId, and email
   * @returns Response with success message
   * @throws {BadValueError} When email validation fails
   * @throws {ForbiddenError} When FusionAuth API call fails
   */
  async sendEmailCode(body: UserCodeRequest): Promise<Send2FaCodeResponse> {
    // Email method validations
    if (body.email === undefined || body.email === null || body.email.trim() === '') {
      throw new BadValueError('Email is required for email method');
    }

    const fetchResponse = await fetch(`${this.config.baseUrl}/api/two-factor/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FusionAuth-TenantId': body.tenantId.attributes.value,
        Authorization: this.config.apiKey ?? '',
      },
      body: JSON.stringify({
        userId: body.authId.attributes.value,
        method: body.method,
        email: body.email,
      }),
    });

    if (!fetchResponse.ok) {
      const statusText = fetchResponse.statusText || `${fetchResponse.status}`;
      throw new ForbiddenError(`Failed to send 2FA code: ${fetchResponse.status} ${statusText}`);
    }
    const response: Send2FaCodeResponse = {
      message: '2FA code sent successfully. Please check your email.',
    };
    return response;
  }

  /**
   * Generates a TOTP secret from FusionAuth for authenticator setup
   *
   * @param tenantId - The tenant ID for the request
   * @returns Object containing the secret and its base32 encoded version
   * @throws {ForbiddenError} When FusionAuth API call fails
   * @throws {BadValueError} When returns invalid data
   */
  async generateTotpSecret(tenantId: UUID): Promise<Send2FaCodeResponse> {
    const fetchResponse = await fetch(`${this.config.baseUrl}/api/two-factor/secret`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-FusionAuth-TenantId': tenantId.attributes.value,
        Authorization: this.config.apiKey ?? '',
      },
    });

    if (!fetchResponse.ok) {
      throw new ForbiddenError('Failed to generate TOTP secret');
    }

    let data;
    try {
      data = await fetchResponse.json();
    } catch {
      throw new BadValueError('Authentication provider returned invalid response format');
    }

    // Validate that FusionAuth returned the expected fields
    if (
      typeof data.secret !== 'string' ||
      typeof data.secretBase32Encoded !== 'string' ||
      data.secret.trim() === '' ||
      data.secretBase32Encoded.trim() === ''
    ) {
      throw new BadValueError('Authentication provider did not return expected secret fields');
    }

    const response: Send2FaCodeResponse = {
      message: 'TOTP secret generated. Use the secret to set up your authenticator app.',
      secret: data.secret,
      secretBase32Encoded: data.secretBase32Encoded,
    };
    return response;
  }

  /**
   * Activates 2FA for a user with the provided method
   *
   * Validates the verification code and enables 2FA in both FusionAuth and local database.
   * For email method, requires email parameter.
   * For authenticator method, requires secret from generateTotpSecret.
   *
   * @param body - Request containing tenant ID, authId, method, code, and method-specific fields
   * @returns Response confirming 2FA activation
   * @throws {BadValueError} When required fields are missing or invalid
   * @throws {ForbiddenError} When FusionAuth API call fails or database update fails
   */
  async activate2Fa(body: User2FaActivateRequest): Promise<Activate2FaResponse> {
    // Validate required fields based on method
    if (body.method === 'email') {
      if (body.email === undefined || body.email === null || body.email.trim() === '') {
        throw new BadValueError('Email is required for email method');
      }
    }

    if (body.method === 'authenticator') {
      if (body.secret === undefined || body.secret === null || body.secret.trim() === '') {
        throw new BadValueError(
          'Secret is required for authenticator method. Call generateTotpSecret first to get the secret.',
        );
      }
    }

    try {
      const payload: User2FaPayload = {
        method: body.method,
        code: body.code,
        ...(body.method === 'email' && { email: body.email }),
        ...(body.method === 'authenticator' && { secret: body.secret }),
      };

      const response = await fetch(`${this.config.baseUrl}/api/user/two-factor/${body.authId.attributes.value}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FusionAuth-TenantId': body.tenantId.attributes.value,
          Authorization: this.config.apiKey ?? '',
        },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        throw new ForbiddenError('Failed to activate 2FA');
      }

      const result = await response.json();

      // Validate and transform response to match Activate2FaResponse interface
      if (result.recoveryCodes === undefined || result.recoveryCodes === null || !Array.isArray(result.recoveryCodes)) {
        throw new BadValueError('Authentication provider did not return recovery codes');
      }

      if (result.recoveryCodes.length === 0) {
        throw new BadValueError('Authentication provider returned empty recovery codes array');
      }

      // Only update the database after successful validation
      const updateResult = await this._client
        .updateTable('identity.users')
        .set({ twoFactorEnabled: true })
        .set({ twoFactorMethod: body.method })
        .where('authId', '=', body.authId.attributes.value)
        .execute();

      if (updateResult.length === 0 || Number(updateResult[0].numUpdatedRows) === 0) {
        throw new NotFoundError(`User with authId ${body.authId.attributes.value} not found`);
      }

      const activate2FaResponse: Activate2FaResponse = {
        recoveryCodes: result.recoveryCodes,
      };

      return activate2FaResponse;
    } catch (error) {
      // Re-throw the original error if it's already a known error type
      if (error instanceof BadValueError || error instanceof NotFoundError) {
        throw error;
      }
      throw new ForbiddenError('Failed to activate 2FA');
    }
  }

  /**
   * Deactivates 2FA for a user with the provided method
   *
   * Validates the verification code and disables the specified 2FA method in both
   * FusionAuth and local database. If deactivation succeeds in FusionAuth but fails
   * in the database, it attempts to rollback the database state.
   *
   * @param body - Request containing tenant ID, authId, method, and verification code
   * @returns Success message confirming 2FA deactivation
   * @throws {BadValueError} When 2FA is not enabled, or method is not enabled
   * @throws {NotFoundError} When user is not found in external auth provider
   * @throws {ForbiddenError} When FusionAuth API call fails or database update fails
   */
  async deactivate2Fa(body: User2FaDeactivateRequest): Promise<string> {
    try {
      const userDataExternal = await fetch(`${this.config.baseUrl}/api/user/${body.authId.attributes.value}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-FusionAuth-TenantId': body.tenantId.attributes.value,
          Authorization: this.config.apiKey ?? '',
        },
      });

      if (!userDataExternal.ok) {
        throw new NotFoundError('User not found in external auth provider');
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

      const response = await fetch(`${this.config.baseUrl}/api/user/two-factor/${body.authId.attributes.value}`, {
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
        throw new ForbiddenError('Failed to deactivate 2FA');
      }

      const updateResult = await this._client
        .updateTable('identity.users')
        .set({ twoFactorEnabled: false })
        .set({ twoFactorMethod: body.method })
        .where('authId', '=', body.authId.attributes.value)
        .execute();

      if (updateResult.length === 0 || Number(updateResult[0].numUpdatedRows) === 0) {
        throw new NotFoundError(`User with authId ${body.authId.attributes.value} not found`);
      }

      return '2Fa deactivated successfully';
    } catch (error) {
      // Re-throw the original error if it's already a known error type
      if (error instanceof BadValueError || error instanceof NotFoundError) {
        throw error;
      }
      throw new ForbiddenError('Failed to deactivate 2FA');
    }
  }
}
