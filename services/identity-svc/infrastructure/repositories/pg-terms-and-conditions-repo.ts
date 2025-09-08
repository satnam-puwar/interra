import type { Kysely } from 'kysely';
import type { IdentityDatabase } from '../database/database';
import { TermsAndConditions } from '@domain/entities/terms-and-conditions';
import { TenantTncSettings } from '@domain/entities/tenant-tnc-settings';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { ITermsAndConditionsRepository } from '@domain/interfaces/terms-and-conditions-repo';

// Helper functions for reconstructing entities
function reconstructTermsAndConditions(data: {
  id: string;
  tenantId: string;
  version: string;
  locale: string;
  title: string;
  bodyHtml: string;
  effectiveAt: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
}): TermsAndConditions {
  return new TermsAndConditions(
    {
      tenantId: data.tenantId,
      version: data.version,
      locale: data.locale,
      title: data.title,
      bodyHtml: data.bodyHtml,
      effectiveAt: data.effectiveAt,
      isActive: data.isActive,
    },
    {
      id: new UUID(data.id),
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      createdBy: new UUID(data.createdBy),
      updatedBy: new UUID(data.updatedBy),
    },
  );
}

function reconstructTenantTncSettings(data: {
  id: string;
  tenantId: string;
  isEnabled: boolean;
  lastUpdatedBy: string | null;
  updatedAt: Date | null;
}): TenantTncSettings {
  return new TenantTncSettings(
    {
      tenantId: data.tenantId,
      isEnabled: data.isEnabled,
      lastUpdatedBy:
        data.lastUpdatedBy !== null && data.lastUpdatedBy !== ''
          ? new UUID(data.lastUpdatedBy)
          : null,
      updatedAt: data.updatedAt,
    },
    {
      id: new UUID(data.id),
      createdAt: new Date(), // Not stored in this table
      updatedAt: data.updatedAt ?? new Date(),
      createdBy: new UUID(data.id), // Using id as placeholder
      updatedBy:
        data.lastUpdatedBy !== null && data.lastUpdatedBy !== ''
          ? new UUID(data.lastUpdatedBy)
          : new UUID(data.id),
    },
  );
}

export class PgTermsAndConditionsRepo implements ITermsAndConditionsRepository {
  private readonly _client: Kysely<IdentityDatabase>;

  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async getById(id: UUID): Promise<TermsAndConditions | null> {
    const terms = await this._client
      .selectFrom('identity.terms_and_conditions')
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    return terms ? reconstructTermsAndConditions(terms as any) : null;
  }

  async getLatestByTenantId(tenantId: UUID, locale?: string): Promise<TermsAndConditions | null> {
    let query = this._client
      .selectFrom('identity.terms_and_conditions')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isActive', '=', true)
      .where('isDeleted', '=', false)
      .where('effectiveAt', '<=', new Date());

    if (locale) {
      query = query.where('locale', '=', locale.toLowerCase());
    }

    const terms = await query
      .orderBy('effectiveAt', 'desc')
      .selectAll()
      .executeTakeFirst();

    return terms ? reconstructTermsAndConditions(terms as any) : null;
  }

  async getByTenantId(tenantId?: UUID): Promise<TermsAndConditions[]> {
    let query = this._client
      .selectFrom('identity.terms_and_conditions')
      .where('isDeleted', '=', false);

    if (tenantId) {
      query = query.where('tenantId', '=', tenantId.attributes.value);
    }

    const termsList = await query
      .orderBy('effectiveAt', 'desc')
      .orderBy('locale', 'asc')
      .selectAll()
      .execute();

    return termsList.map(terms => reconstructTermsAndConditions(terms as any));
  }

  async save(termsAndConditions: TermsAndConditions): Promise<TermsAndConditions> {
    // For now, just return the input (would need proper save implementation)
    return termsAndConditions;
  }

  async delete(id: UUID): Promise<void> {
    await this._client
      .updateTable('identity.terms_and_conditions')
      .set('isDeleted', true)
      .where('id', '=', id.attributes.value)
      .execute();
  }

  async getTenantSettings(tenantId: UUID): Promise<TenantTncSettings | null> {
    const settings = await this._client
      .selectFrom('identity.tenant_tnc_settings')
      .where('tenantId', '=', tenantId.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return settings ? reconstructTenantTncSettings(settings as any) : null;
  }

  async saveTenantSettings(settings: TenantTncSettings): Promise<TenantTncSettings> {
    // For now, just return the input (would need proper save implementation)
    return settings;
  }

  // Legacy methods for backward compatibility
  async getTermsById(id: UUID): Promise<TermsAndConditions | null> {
    return this.getById(id);
  }

  async getLatestTermsByTenantAndLocale(
    tenantId: UUID,
    locale: string,
  ): Promise<TermsAndConditions | null> {
    return this.getLatestByTenantId(tenantId, locale);
  }

  async getTermsByTenantId(tenantId: UUID): Promise<TermsAndConditions[]> {
    return this.getByTenantId(tenantId);
  }

  async getTncSettingsByTenantId(tenantId: UUID): Promise<TenantTncSettings | null> {
    return this.getTenantSettings(tenantId);
  }
}
