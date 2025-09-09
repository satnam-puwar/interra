import type { Kysely } from 'kysely';
import type { IdentityDatabase } from '../database/database';
import { TermsAndConditions } from '@domain/entities/terms-and-conditions';
import { TenantTncSettings } from '@domain/entities/tenant-tnc-settings';
import { UUID } from '@intterra/shared-domain/value-objects';

export interface ITermsAndConditionsRepository {
  // Terms & Conditions READ operations
  getTermsById(id: UUID): Promise<TermsAndConditions | null>;
  getLatestTermsByTenantAndLocale(
    tenantId: UUID,
    locale: string,
  ): Promise<TermsAndConditions | null>;
  getTermsByTenantId(tenantId: UUID): Promise<TermsAndConditions[]>;

  // Tenant T&C Settings READ operations
  getTncSettingsByTenantId(tenantId: UUID): Promise<TenantTncSettings | null>;
}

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

  async getTermsById(id: UUID): Promise<TermsAndConditions | null> {
    const terms = await this._client
      .selectFrom('identity.terms_and_conditions')
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    return terms ? reconstructTermsAndConditions(terms) : null;
  }

  async getLatestTermsByTenantAndLocale(
    tenantId: UUID,
    locale: string,
  ): Promise<TermsAndConditions | null> {
    const terms = await this._client
      .selectFrom('identity.terms_and_conditions')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('locale', '=', locale.toLowerCase())
      .where('isActive', '=', true)
      .where('isDeleted', '=', false)
      .where('effectiveAt', '<=', new Date())
      .orderBy('effectiveAt', 'desc')
      .selectAll()
      .executeTakeFirst();

    return terms ? reconstructTermsAndConditions(terms) : null;
  }

  async getTermsByTenantId(tenantId: UUID): Promise<TermsAndConditions[]> {
    const termsList = await this._client
      .selectFrom('identity.terms_and_conditions')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .orderBy('effectiveAt', 'desc')
      .orderBy('locale', 'asc')
      .selectAll()
      .execute();

    return termsList.map(reconstructTermsAndConditions);
  }

  async getTncSettingsByTenantId(tenantId: UUID): Promise<TenantTncSettings | null> {
    const settings = await this._client
      .selectFrom('identity.tenant_tnc_settings')
      .where('tenantId', '=', tenantId.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return settings ? reconstructTenantTncSettings(settings) : null;
  }
}
