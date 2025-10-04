import type {
  UserActivate2FaRequest,
  User2FaRequest,
  UserDeactivate2FaRequest,
  User2FaPayload,
} from '@domain/interfaces/user-2fa-service';
import { getExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';
import type { ExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';
import type { IUser2FaRepository } from '@domain/interfaces/user-2fa-repo';
import type { IdentityDatabase } from '@infrastructure/database/database';
import type { Kysely } from 'kysely';

export class PgUser2FaRepo implements IUser2FaRepository {
  private readonly config: ExternalauthConfig;
  private readonly _client: Kysely<IdentityDatabase>;
  constructor(client: Kysely<IdentityDatabase>) {
    this.config = getExternalauthConfig();
    this._client = client;
  }

  async send2FaCode(body: User2FaRequest): Promise<string> {
    const response = await fetch(`${this.config.baseUrl}/api/two-factor/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FusionAuth-TenantId': body.tenantId,
        Authorization: this.config.apiKey ?? '',
      },
      body: JSON.stringify({
        userId: body.userId,
        method: body.method,
        email: body.email, // temporary email to bypass validation (body.email)
      }),
    });

    if (response.status !== 200) {
      const error = await response.text();
      throw new Error(`Failed to send 2FA code: ${response.status} ${error}`);
    }
    return 'Success';
  }

  async activate2Fa(body: UserActivate2FaRequest): Promise<object> {
    let fusionAuthActivated = false;
    try {
      const payload: User2FaPayload = {
        method: body.method,
        email: body.email,
        code: body.code,
      };
      if (body.method === 'authenticator') {
        if (body.secret === null || body.secret === undefined || body.secret === '') {
          throw new Error('Secret is required for authenticator method');
        }
        payload.secret = body.secret;
      }
      const response = await fetch(`${this.config.baseUrl}/api/user/two-factor/${body.userId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FusionAuth-TenantId': body.tenantId,
          Authorization: this.config.apiKey ?? '',
        },
        body: JSON.stringify(payload),
      });
      if (response.status !== 200) {
        const error = await response.text();
        throw new Error(`Failed to activate 2FA: ${response.status} ${error}`);
      }
      fusionAuthActivated = true;
      await this._client
        .updateTable('identity.users')
        .set({ twoFactorEnabled: true })
        .set({ twoFactorMethod: body.method })
        .where('authId', '=', body.userId)
        .execute();
      return response.json();
    } catch (error) {
      if (fusionAuthActivated) {
        await this._client
          .updateTable('identity.users')
          .set({ twoFactorEnabled: false })
          .set({ twoFactorMethod: body.method })
          .where('authId', '=', body.userId)
          .execute();
      }
      throw new Error(
        `Failed to activate 2FA: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async deactivate2Fa(body: UserDeactivate2FaRequest): Promise<string> {
    let fusionAuthActivated = true;
    try {
      const userData = await fetch(`${this.config.baseUrl}/api/user/${body.userId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-FusionAuth-TenantId': body.tenantId,
          Authorization: this.config.apiKey ?? '',
        },
      });

      if (!userData.ok) throw new Error('User not found in FusionAuth');

      const user = await userData.json();
      if (user.user.twoFactor === undefined) {
        throw new Error('2FA is not enabled for this user');
      }
      if (user.user.twoFactor.methods.length === 0) {
        throw new Error('2FA is not enabled for this user');
      }
      const methodId = user.user.twoFactor.methods.find(
        (m: { id: string; method: string }) => m.method === body.method,
      )?.id;

      if (methodId === undefined || methodId === null) {
        throw new Error(`Requested 2FA method "${body.method}" is not enabled for this user`);
      }

      const response = await fetch(`${this.config.baseUrl}/api/user/two-factor/${body.userId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-FusionAuth-TenantId': body.tenantId,
          Authorization: this.config.apiKey ?? '',
        },
        body: JSON.stringify({
          code: body.code,
          methodId: methodId,
        }),
      });

      if (response.status !== 200) {
        const error = await response.text();
        throw new Error(`Failed to deactivate 2FA: ${response.status} ${error}`);
      }
      fusionAuthActivated = false;

      await this._client
        .updateTable('identity.users')
        .set({ twoFactorEnabled: false })
        .set({ twoFactorMethod: 'email' })
        .where('authId', '=', body.userId)
        .execute();

      return '2Fa deactivated successfully';
    } catch (error) {
      if (!fusionAuthActivated) {
        await this._client
          .updateTable('identity.users')
          .set({ twoFactorEnabled: true })
          .set({ twoFactorMethod: 'email' })
          .where('authId', '=', body.userId)
          .execute();
      }
      throw new Error(
        `Failed to deactivate 2FA: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
