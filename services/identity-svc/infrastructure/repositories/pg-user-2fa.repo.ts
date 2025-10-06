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
    if (body.userId === undefined || body.userId === null) {
      throw new Error('User ID is required');
    }
    const userData = await this._client
      .selectFrom('identity.users')
      .select(['authId'])
      .where('id', '=', body.userId)
      .executeTakeFirst();
    if (userData === undefined) {
      throw new Error('User not found in local database');
    }
    const response = await fetch(`${this.config.baseUrl}/api/two-factor/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FusionAuth-TenantId': body.tenantId,
        Authorization: this.config.apiKey ?? '',
      },
      body: JSON.stringify({
        userId: userData.authId,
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
    if (body.method !== 'email') {
      throw new Error(
        `Two-factor method '${body.method}' is not yet supported. Currently only 'email' is implemented.`,
      );
    }
    let fusionAuthActivated = false;
    if (body.userId === undefined || body.userId === null) {
      throw new Error('User ID is required');
    }
    const userData = await this._client
      .selectFrom('identity.users')
      .select(['authId'])
      .where('id', '=', body.userId)
      .executeTakeFirst();
    if (userData === undefined) {
      throw new Error('User not found in local database');
    }
    try {
      const payload: User2FaPayload = {
        method: body.method,
        email: body.email,
        code: body.code,
      };

      const response = await fetch(
        `${this.config.baseUrl}/api/user/two-factor/${userData.authId}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-FusionAuth-TenantId': body.tenantId,
            Authorization: this.config.apiKey ?? '',
          },
          body: JSON.stringify(payload),
        },
      );
      if (response.status !== 200) {
        const error = await response.text();
        throw new Error(`Failed to activate 2FA: ${response.status} ${error}`);
      }
      fusionAuthActivated = true;
      await this._client
        .updateTable('identity.users')
        .set({ twoFactorEnabled: true })
        .set({ twoFactorMethod: body.method })
        .where('authId', '=', userData.authId)
        .execute();
      return response.json();
    } catch (error) {
      if (fusionAuthActivated) {
        await this._client
          .updateTable('identity.users')
          .set({ twoFactorEnabled: true })
          .set({ twoFactorMethod: body.method })
          .where('authId', '=', userData.authId)
          .execute();
      }
      throw new Error(
        `Failed to activate 2FA: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async deactivate2Fa(body: UserDeactivate2FaRequest): Promise<string> {
    if (body.method !== 'email') {
      throw new Error(
        `Two-factor method '${body.method}' is not yet supported. Currently only 'email' is implemented.`,
      );
    }
    let fusionAuthDeactivated = false;
    if (body.userId === undefined || body.userId === null) {
      throw new Error('User ID is required');
    }
    const userData = await this._client
      .selectFrom('identity.users')
      .select(['authId'])
      .where('id', '=', body.userId)
      .executeTakeFirst();
    if (userData === undefined) {
      throw new Error('User not found in local database');
    }
    try {
      const userDataExternal = await fetch(`${this.config.baseUrl}/api/user/${userData.authId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-FusionAuth-TenantId': body.tenantId,
          Authorization: this.config.apiKey ?? '',
        },
      });

      if (!userDataExternal.ok) throw new Error('User not found in FusionAuth');

      const user = await userDataExternal.json();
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

      const response = await fetch(
        `${this.config.baseUrl}/api/user/two-factor/${userData.authId}`,
        {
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
        },
      );

      if (response.status !== 200) {
        const error = await response.text();
        throw new Error(`Failed to deactivate 2FA: ${response.status} ${error}`);
      }
      fusionAuthDeactivated = true;

      await this._client
        .updateTable('identity.users')
        .set({ twoFactorEnabled: false })
        .set({ twoFactorMethod: 'email' })
        .where('authId', '=', userData.authId)
        .execute();

      return '2Fa deactivated successfully';
    } catch (error) {
      if (fusionAuthDeactivated) {
        await this._client
          .updateTable('identity.users')
          .set({ twoFactorEnabled: false })
          .set({ twoFactorMethod: 'email' })
          .where('authId', '=', userData.authId)
          .execute();
      }
      throw new Error(
        `Failed to deactivate 2FA: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
