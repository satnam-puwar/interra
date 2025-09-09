import type { Kysely } from 'kysely';
import type { IdentityDatabase } from '../database/database';
import { TermsAndConditions } from '@domain/entities/terms-and-conditions';
import { UUID } from '@intterra/shared-domain/value-objects';
import { randomUUID } from 'node:crypto';
import type { ITermsAndConditionsRepository } from '@domain/interfaces/terms-and-conditions-repo';

// Helper function for reconstructing entities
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

export class PgTermsAndConditionsRepo implements ITermsAndConditionsRepository {
  private readonly _client: Kysely<IdentityDatabase>;

  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  // Domain interface methods
  async getLatestByTenantId(tenantId: UUID, locale?: string): Promise<TermsAndConditions | null> {
    if (locale != null && locale !== '') {
      return this.getLatestTermsByTenantAndLocale(tenantId, locale);
    }

    // If no locale specified, get the latest for any locale
    const terms = await this._client
      .selectFrom('identity.terms_and_conditions')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isActive', '=', true)
      .where('isDeleted', '=', false)
      .where('effectiveAt', '<=', new Date())
      .orderBy('effectiveAt', 'desc')
      .orderBy('createdAt', 'desc')
      .selectAll()
      .executeTakeFirst();

    return terms ? reconstructTermsAndConditions(terms) : null;
  }

  async getById(id: UUID): Promise<TermsAndConditions | null> {
    return this.getTermsById(id);
  }

  async save(termsAndConditions: TermsAndConditions): Promise<TermsAndConditions> {
    const id = termsAndConditions.id?.attributes.value ?? randomUUID();
    const exists = await this._client
      .selectFrom('identity.terms_and_conditions')
      .where('id', '=', id)
      .select(['id'])
      .executeTakeFirst();

    if (exists) {
      await this._client
        .updateTable('identity.terms_and_conditions')
        .set({
          tenantId: termsAndConditions.attributes.tenantId,
          version: termsAndConditions.attributes.version,
          locale: termsAndConditions.attributes.locale,
          title: termsAndConditions.attributes.title,
          bodyHtml: termsAndConditions.attributes.bodyHtml,
          effectiveAt: termsAndConditions.attributes.effectiveAt,
          isActive: termsAndConditions.attributes.isActive,
          updatedAt: new Date(),
          updatedBy: termsAndConditions.updatedBy.attributes.value,
        })
        .where('id', '=', id)
        .execute();
    } else {
      await this._client
        .insertInto('identity.terms_and_conditions')
        .values({
          id,
          tenantId: termsAndConditions.attributes.tenantId,
          version: termsAndConditions.attributes.version,
          locale: termsAndConditions.attributes.locale,
          title: termsAndConditions.attributes.title,
          bodyHtml: termsAndConditions.attributes.bodyHtml,
          effectiveAt: termsAndConditions.attributes.effectiveAt,
          isActive: termsAndConditions.attributes.isActive,
          createdAt: termsAndConditions.createdAt,
          updatedAt: termsAndConditions.updatedAt,
          createdBy: termsAndConditions.createdBy.attributes.value,
          updatedBy: termsAndConditions.updatedBy.attributes.value,
          isDeleted: false,
        })
        .execute();
    }
    const refreshed = await this.getTermsById(new UUID(id));
    return refreshed!;
  }

  // Private infrastructure-specific helper methods
  private async getTermsById(id: UUID): Promise<TermsAndConditions | null> {
    const terms = await this._client
      .selectFrom('identity.terms_and_conditions')
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    return terms ? reconstructTermsAndConditions(terms) : null;
  }

  private async getLatestTermsByTenantAndLocale(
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
}
