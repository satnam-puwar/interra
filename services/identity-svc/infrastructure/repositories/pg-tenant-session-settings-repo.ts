import type { ITenantSessionSettingsRepository } from '@domain/interfaces/tenant-session-settings-repo';
import type { IdentityDatabase } from '@infrastructure/database/database';
import type { Kysely, Selectable } from 'kysely';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import { TenantSessionSettings } from '@domain/entities/tenant-session-settings';

function reconstructTenantSessionSettings(
  settingsData: Selectable<IdentityDatabase['identity.tenant_session_settings']>,
): TenantSessionSettings {
  return TenantSessionSettings.create(
    {
      tenantId: new UUID(settingsData.tenantId),
      maxConcurrentSessions: settingsData.maxConcurrentSessions,
      maxInactivePeriodSeconds: settingsData.maxInactivePeriodSeconds,
    },
    {
      id: new UUID(settingsData.id),
      createdAt: settingsData.createdAt,
      updatedAt: settingsData.updatedAt,
      createdBy: new UUID(settingsData.createdBy),
      updatedBy: new UUID(settingsData.updatedBy),
    },
  );
}

export class PgTenantSessionSettingsRepo implements ITenantSessionSettingsRepository {
  constructor(private readonly _client: Kysely<IdentityDatabase>) {}

  async getTenantSessionSettings(tenantId: UUID): Promise<TenantSessionSettings | null> {
    const settingsData = await this._client
      .selectFrom('identity.tenant_session_settings')
      .selectAll()
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirst();

    return settingsData ? reconstructTenantSessionSettings(settingsData) : null;
  }

  async save(settings: TenantSessionSettings): Promise<TenantSessionSettings> {
    const savedSettings = await this._client
      .insertInto('identity.tenant_session_settings')
      .values({
        id: settings.id.attributes.value,
        tenantId: settings.attributes.tenantId.attributes.value,
        maxConcurrentSessions: settings.attributes.maxConcurrentSessions,
        maxInactivePeriodSeconds: settings.attributes.maxInactivePeriodSeconds,
        createdBy: settings.createdBy.attributes.value,
        updatedBy: settings.updatedBy.attributes.value,
      })
      .onConflict(oc =>
        oc.columns(['tenantId']).doUpdateSet({
          maxConcurrentSessions: settings.attributes.maxConcurrentSessions,
          maxInactivePeriodSeconds: settings.attributes.maxInactivePeriodSeconds,
          updatedBy: settings.updatedBy.attributes.value,
          updatedAt: new Date(),
        }),
      )
      .returning([
        'id',
        'tenantId',
        'maxConcurrentSessions',
        'maxInactivePeriodSeconds',
        'createdAt',
        'updatedAt',
        'createdBy',
        'updatedBy',
      ])
      .executeTakeFirst();

    if (savedSettings === null || savedSettings === undefined) {
      throw new NotFoundError('Failed to save tenant session settings');
    }

    return reconstructTenantSessionSettings(savedSettings);
  }
}
