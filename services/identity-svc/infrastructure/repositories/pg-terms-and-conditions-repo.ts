import type { Kysely } from 'kysely';
import type { IdentityDatabase } from '../database/database';
import { TermsAndConditions } from '@domain/entities/terms-and-conditions';
import { UUID } from '@intterra/shared-domain/value-objects';
import { randomUUID } from 'node:crypto';
import type { ITermsAndConditionsRepository } from '@domain/interfaces/terms-and-conditions-repo';

// Helper function for reconstructing entities from joined data
function reconstructTermsAndConditions(data: {
  // Main terms data
  id: string;
  tenantId: string;
  version: string;
  effectiveAt: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  // Translation data
  locale: string;
  title: string;
  bodyHtml: string;
  translationId?: string;
  translationCreatedAt?: Date;
  translationUpdatedAt?: Date;
  translationCreatedBy?: string;
  translationUpdatedBy?: string;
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
  async getByTenantId(tenantId: UUID, locale?: string): Promise<TermsAndConditions | null> {
    if (locale != null && locale !== '') {
      return this.getLatestTermsByTenantAndLocale(tenantId, locale);
    }

    // If no locale specified, get the latest for any locale (default to 'en')
    return this.getLatestTermsByTenantAndLocale(tenantId, 'en');
  }

  async getById(id: UUID): Promise<TermsAndConditions | null> {
    // Get the base terms record first
    const baseTerms = await this._client
      .selectFrom('identity.terms_and_conditions')
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    if (!baseTerms) {
      return null;
    }

    // Get any translation (prioritize 'en' if available)
    const translation = await this._client
      .selectFrom('identity.terms_and_conditions_translations')
      .where('termsAndConditionsId', '=', id.attributes.value)
      .orderBy('locale', 'asc') // This will put 'en' first if it exists
      .selectAll()
      .executeTakeFirst();

    if (!translation) {
      return null; // No translations available
    }

    return reconstructTermsAndConditions({
      id: baseTerms.id,
      tenantId: baseTerms.tenantId,
      version: baseTerms.version,
      effectiveAt: baseTerms.effectiveAt,
      isActive: baseTerms.isActive,
      createdAt: baseTerms.createdAt,
      updatedAt: baseTerms.updatedAt,
      createdBy: baseTerms.createdBy,
      updatedBy: baseTerms.updatedBy,
      locale: translation.locale,
      title: translation.title,
      bodyHtml: translation.bodyHtml,
      translationId: translation.id,
      translationCreatedAt: translation.createdAt,
      translationUpdatedAt: translation.updatedAt,
      translationCreatedBy: translation.createdBy,
      translationUpdatedBy: translation.updatedBy,
    });
  }

  async save(termsAndConditions: TermsAndConditions): Promise<TermsAndConditions> {
    const id = termsAndConditions.id?.attributes.value ?? randomUUID();

    // Use merge upsert for the base terms record (mirroring users repo pattern)
    const upsertedTerms = await this._client
      .insertInto('identity.terms_and_conditions')
      .values({
        id,
        tenantId: termsAndConditions.attributes.tenantId,
        version: termsAndConditions.attributes.version,
        effectiveAt: termsAndConditions.attributes.effectiveAt,
        isActive: termsAndConditions.attributes.isActive,
        createdAt: termsAndConditions.createdAt,
        updatedAt: termsAndConditions.updatedAt,
        createdBy: termsAndConditions.createdBy.attributes.value,
        updatedBy: termsAndConditions.updatedBy.attributes.value,
        isDeleted: false,
      })
      .onConflict(oc =>
        oc.columns(['id']).doUpdateSet({
          tenantId: termsAndConditions.attributes.tenantId,
          version: termsAndConditions.attributes.version,
          effectiveAt: termsAndConditions.attributes.effectiveAt,
          isActive: termsAndConditions.attributes.isActive,
          // preserve original createdBy, only update updatedBy/updatedAt on conflict
          updatedBy: termsAndConditions.updatedBy.attributes.value,
          updatedAt: new Date(),
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    // Use merge upsert for the translation record (mirroring users repo pattern)
    const upsertedTranslation = await this._client
      .insertInto('identity.terms_and_conditions_translations')
      .values({
        id: randomUUID(),
        termsAndConditionsId: id,
        locale: termsAndConditions.attributes.locale,
        title: termsAndConditions.attributes.title,
        bodyHtml: termsAndConditions.attributes.bodyHtml,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: termsAndConditions.createdBy.attributes.value,
        updatedBy: termsAndConditions.updatedBy.attributes.value,
      })
      .onConflict(oc =>
        oc.columns(['termsAndConditionsId', 'locale']).doUpdateSet({
          title: termsAndConditions.attributes.title,
          bodyHtml: termsAndConditions.attributes.bodyHtml,
          // preserve original createdBy, only update updatedBy/updatedAt on conflict
          updatedBy: termsAndConditions.updatedBy.attributes.value,
          updatedAt: new Date(),
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    // Reconstruct the entity from the upserted data without additional DB call
    return reconstructTermsAndConditions({
      id: upsertedTerms.id,
      tenantId: upsertedTerms.tenantId,
      version: upsertedTerms.version,
      effectiveAt: upsertedTerms.effectiveAt,
      isActive: upsertedTerms.isActive,
      createdAt: upsertedTerms.createdAt,
      updatedAt: upsertedTerms.updatedAt,
      createdBy: upsertedTerms.createdBy,
      updatedBy: upsertedTerms.updatedBy,
      locale: upsertedTranslation.locale,
      title: upsertedTranslation.title,
      bodyHtml: upsertedTranslation.bodyHtml,
      translationId: upsertedTranslation.id,
      translationCreatedAt: upsertedTranslation.createdAt,
      translationUpdatedAt: upsertedTranslation.updatedAt,
      translationCreatedBy: upsertedTranslation.createdBy,
      translationUpdatedBy: upsertedTranslation.updatedBy,
    });
  }

  // Private infrastructure-specific helper methods
  private async getLatestTermsByTenantAndLocale(
    tenantId: UUID,
    locale: string,
  ): Promise<TermsAndConditions | null> {
    const result = await this._client
      .selectFrom('identity.terms_and_conditions as tc')
      .innerJoin(
        'identity.terms_and_conditions_translations as tct',
        'tc.id',
        'tct.termsAndConditionsId',
      )
      .where('tc.tenantId', '=', tenantId.attributes.value)
      .where('tct.locale', '=', locale.toLowerCase())
      .where('tc.isActive', '=', true)
      .where('tc.isDeleted', '=', false)
      .where('tc.effectiveAt', '<=', new Date())
      .orderBy('tc.effectiveAt', 'desc')
      .orderBy('tc.createdAt', 'desc')
      .select([
        'tc.id',
        'tc.tenantId',
        'tc.version',
        'tc.effectiveAt',
        'tc.isActive',
        'tc.createdAt',
        'tc.updatedAt',
        'tc.createdBy',
        'tc.updatedBy',
        'tct.locale',
        'tct.title',
        'tct.bodyHtml',
        'tct.id as translationId',
        'tct.createdAt as translationCreatedAt',
        'tct.updatedAt as translationUpdatedAt',
        'tct.createdBy as translationCreatedBy',
        'tct.updatedBy as translationUpdatedBy',
      ])
      .executeTakeFirst();

    return result ? reconstructTermsAndConditions(result) : null;
  }
}
