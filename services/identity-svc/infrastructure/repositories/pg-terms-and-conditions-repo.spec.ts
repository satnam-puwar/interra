import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { TermsAndConditions } from '@domain/entities/terms-and-conditions';
import { PgTermsAndConditionsRepo } from './pg-terms-and-conditions-repo';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';

describe('PgTermsAndConditionsRepo', () => {
  let db: Kysely<IdentityDatabase>;
  let termsRepo: PgTermsAndConditionsRepo;
  let pool: Pool;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];

  const systemUserId = new UUID();
  const testTenantId = new UUID().attributes.value;

  beforeAll(async () => {
    const snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
    pool = new Pool({ ...snapshot.connectionConfig, max: 1 });
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({
        pool,
      }),
      plugins: [new CamelCasePlugin()],
    });
    termsRepo = new PgTermsAndConditionsRepo(db);
  }, 60000);

  afterAll(async () => {
    await db.destroy();
    await pgContainer.stop();
  });

  afterEach(async () => {
    await pool.query('ROLLBACK');
  });

  beforeEach(async () => {
    await pool.query('BEGIN');

    // Create tenant record for foreign key constraint
    await db
      .insertInto('identity.tenants')
      .values({
        id: testTenantId,
        name: 'Test Tenant',
        contactEmail: 'test@example.com',
        contactNumber: null,
        address: null,
        externalAuthId: new UUID().attributes.value,
        isActive: true,
        isPublic: false,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();
  });

  function createMockTermsAndConditions(
    overrides: {
      tenantId?: string;
      version?: string;
      locale?: string;
      title?: string;
      bodyHtml?: string;
      effectiveAt?: Date;
      isActive?: boolean;
    } = {},
  ): TermsAndConditions {
    return TermsAndConditions.create(
      {
        tenantId: overrides.tenantId ?? testTenantId,
        version: overrides.version ?? '1.0.0',
        locale: overrides.locale ?? 'en',
        title: overrides.title ?? 'Terms and Conditions',
        bodyHtml: overrides.bodyHtml ?? '<h1>Test Terms</h1><p>These are the test terms.</p>',
        effectiveAt: overrides.effectiveAt ?? new Date(),
        isActive: overrides.isActive ?? true,
      },
      systemUserId,
      systemUserId,
    );
  }

  describe('save', () => {
    it('should save a new terms and conditions record', async () => {
      const terms = createMockTermsAndConditions();
      const savedTerms = await termsRepo.save(terms);

      expect(savedTerms).toBeInstanceOf(TermsAndConditions);
      expect(savedTerms.tenantId).toBe(testTenantId);
      expect(savedTerms.version).toBe('1.0.0');
      expect(savedTerms.locale).toBe('en');
      expect(savedTerms.title).toBe('Terms and Conditions');
      expect(savedTerms.bodyHtml).toBe('<h1>Test Terms</h1><p>These are the test terms.</p>');
      expect(savedTerms.isActive).toBe(true);
      expect(savedTerms.id).toBeInstanceOf(UUID);
      expect(savedTerms.createdAt).toBeInstanceOf(Date);
      expect(savedTerms.updatedAt).toBeInstanceOf(Date);
    });

    it('should normalize locale to lowercase when saving', async () => {
      const terms = createMockTermsAndConditions({ locale: 'EN-US' });
      const savedTerms = await termsRepo.save(terms);

      expect(savedTerms.locale).toBe('en-us');
    });

    it('should update an existing terms and conditions record', async () => {
      const terms = createMockTermsAndConditions();
      const savedTerms = await termsRepo.save(terms);

      // Update the content
      savedTerms.updateContent('Updated Title', '<h1>Updated Terms</h1>', systemUserId);
      const updatedTerms = await termsRepo.save(savedTerms);

      expect(updatedTerms.id.attributes.value).toBe(savedTerms.id.attributes.value);
      expect(updatedTerms.title).toBe('Updated Title');
      expect(updatedTerms.bodyHtml).toBe('<h1>Updated Terms</h1>');
    });

    it('should update existing translation on conflict', async () => {
      const terms = createMockTermsAndConditions({
        locale: 'en',
        title: 'Original Title',
      });
      const savedTerms = await termsRepo.save(terms);

      // Create another terms with same locale (should update translation)
      savedTerms.updateContent('Updated Title', '<p>Updated content</p>', systemUserId);
      const updatedTerms = await termsRepo.save(savedTerms);

      // Verify only one translation exists
      const translations = await db
        .selectFrom('identity.terms_and_conditions_translations')
        .selectAll()
        .where('termsAndConditionsId', '=', savedTerms.id.attributes.value)
        .where('locale', '=', 'en')
        .execute();

      expect(translations).toHaveLength(1);
      expect(translations[0].title).toBe('Updated Title');
      expect(updatedTerms.title).toBe('Updated Title');
    });

    it('should save terms with future effective date', async () => {
      const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days from now
      const terms = createMockTermsAndConditions({ effectiveAt: futureDate });
      const savedTerms = await termsRepo.save(terms);

      expect(savedTerms.effectiveAt.getTime()).toBe(futureDate.getTime());
    });

    it('should save inactive terms and conditions', async () => {
      const terms = createMockTermsAndConditions({ isActive: false });
      const savedTerms = await termsRepo.save(terms);

      expect(savedTerms.isActive).toBe(false);
    });

    it('should save multiple versions for the same tenant', async () => {
      const terms1 = createMockTermsAndConditions({ version: '1.0.0' });
      const terms2 = createMockTermsAndConditions({ version: '2.0.0' });

      const savedTerms1 = await termsRepo.save(terms1);
      const savedTerms2 = await termsRepo.save(terms2);

      expect(savedTerms1.version).toBe('1.0.0');
      expect(savedTerms2.version).toBe('2.0.0');
      expect(savedTerms1.id.attributes.value).not.toBe(savedTerms2.id.attributes.value);
    });

    it('should preserve createdBy on update', async () => {
      const originalUserId = new UUID();
      const updaterUserId = new UUID();

      const terms = TermsAndConditions.create(
        {
          tenantId: testTenantId,
          version: '1.0.0',
          locale: 'en',
          title: 'Original',
          bodyHtml: '<p>Original</p>',
          effectiveAt: new Date(),
        },
        originalUserId,
        originalUserId,
      );

      const savedTerms = await termsRepo.save(terms);
      expect(savedTerms.createdBy.attributes.value).toBe(originalUserId.attributes.value);

      // Update with different user
      savedTerms.updateContent('Updated', '<p>Updated</p>', updaterUserId);
      const updatedTerms = await termsRepo.save(savedTerms);

      // createdBy should remain unchanged, updatedBy should be new user
      expect(updatedTerms.createdBy.attributes.value).toBe(originalUserId.attributes.value);
      expect(updatedTerms.updatedBy.attributes.value).toBe(updaterUserId.attributes.value);
    });
  });

  describe('getById', () => {
    it('should get terms and conditions by id', async () => {
      const terms = createMockTermsAndConditions();
      const savedTerms = await termsRepo.save(terms);

      const foundTerms = await termsRepo.getById(savedTerms.id);

      expect(foundTerms).not.toBeNull();
      expect(foundTerms?.id.attributes.value).toBe(savedTerms.id.attributes.value);
      expect(foundTerms?.tenantId).toBe(testTenantId);
      expect(foundTerms?.version).toBe('1.0.0');
      expect(foundTerms?.title).toBe('Terms and Conditions');
    });

    it('should return null for non-existent id', async () => {
      const nonExistentId = new UUID();
      const foundTerms = await termsRepo.getById(nonExistentId);

      expect(foundTerms).toBeNull();
    });

    it('should return null for deleted terms and conditions', async () => {
      const terms = createMockTermsAndConditions();
      const savedTerms = await termsRepo.save(terms);

      // Mark as deleted
      await db
        .updateTable('identity.terms_and_conditions')
        .set({ isDeleted: true })
        .where('id', '=', savedTerms.id.attributes.value)
        .execute();

      const foundTerms = await termsRepo.getById(savedTerms.id);

      expect(foundTerms).toBeNull();
    });

    it('should return terms with English locale by default', async () => {
      const terms = createMockTermsAndConditions({ locale: 'en' });
      const savedTerms = await termsRepo.save(terms);

      const foundTerms = await termsRepo.getById(savedTerms.id);

      expect(foundTerms).not.toBeNull();
      expect(foundTerms?.locale).toBe('en');
    });

    it('should return null when no translations exist', async () => {
      const terms = createMockTermsAndConditions();
      const savedTerms = await termsRepo.save(terms);

      // Delete all translations
      await db
        .deleteFrom('identity.terms_and_conditions_translations')
        .where('termsAndConditionsId', '=', savedTerms.id.attributes.value)
        .execute();

      const foundTerms = await termsRepo.getById(savedTerms.id);

      expect(foundTerms).toBeNull();
    });
  });

  describe('getByTenantId', () => {
    it('should get latest terms by tenant id with default locale', async () => {
      const terms = createMockTermsAndConditions();
      const savedTerms = await termsRepo.save(terms);

      const foundTerms = await termsRepo.getByTenantId(new UUID(testTenantId));

      expect(foundTerms).not.toBeNull();
      expect(foundTerms?.tenantId).toBe(testTenantId);
      expect(foundTerms?.id.attributes.value).toBe(savedTerms.id.attributes.value);
    });

    it('should get latest terms by tenant id with specific locale', async () => {
      const termsEn = createMockTermsAndConditions({ locale: 'en', title: 'English Terms' });
      const termsFr = createMockTermsAndConditions({ locale: 'fr', title: 'French Terms' });

      await termsRepo.save(termsEn);
      const savedTermsFr = await termsRepo.save(termsFr);

      const foundTerms = await termsRepo.getByTenantId(new UUID(testTenantId), 'fr');

      expect(foundTerms).not.toBeNull();
      expect(foundTerms?.locale).toBe('fr');
      expect(foundTerms?.title).toBe('French Terms');
      expect(foundTerms?.id.attributes.value).toBe(savedTermsFr.id.attributes.value);
    });

    it('should return the most recent effective terms when multiple versions exist', async () => {
      const pastDate = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000); // 60 days ago
      const recentDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days ago

      const oldTerms = createMockTermsAndConditions({
        version: '1.0.0',
        effectiveAt: pastDate,
        title: 'Old Terms',
      });
      const newTerms = createMockTermsAndConditions({
        version: '2.0.0',
        effectiveAt: recentDate,
        title: 'New Terms',
      });

      await termsRepo.save(oldTerms);
      await termsRepo.save(newTerms);

      const foundTerms = await termsRepo.getByTenantId(new UUID(testTenantId));

      expect(foundTerms).not.toBeNull();
      expect(foundTerms?.title).toBe('New Terms');
      expect(foundTerms?.version).toBe('2.0.0');
    });

    it('should not return terms with future effective date', async () => {
      const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days from now

      const futureTerms = createMockTermsAndConditions({
        effectiveAt: futureDate,
        title: 'Future Terms',
      });

      await termsRepo.save(futureTerms);

      const foundTerms = await termsRepo.getByTenantId(new UUID(testTenantId));

      expect(foundTerms).toBeNull();
    });

    it('should return null when no terms exist for tenant', async () => {
      const nonExistentTenantId = new UUID();
      const foundTerms = await termsRepo.getByTenantId(nonExistentTenantId);

      expect(foundTerms).toBeNull();
    });

    it('should return null when no terms exist for specified locale', async () => {
      const terms = createMockTermsAndConditions({ locale: 'en' });
      await termsRepo.save(terms);

      const foundTerms = await termsRepo.getByTenantId(new UUID(testTenantId), 'fr');

      expect(foundTerms).toBeNull();
    });

    it('should default to English locale when no locale specified', async () => {
      const termsEn = createMockTermsAndConditions({ locale: 'en', title: 'English Terms' });
      const termsFr = createMockTermsAndConditions({ locale: 'fr', title: 'French Terms' });

      await termsRepo.save(termsEn);
      await termsRepo.save(termsFr);

      const foundTerms = await termsRepo.getByTenantId(new UUID(testTenantId));

      expect(foundTerms).not.toBeNull();
      expect(foundTerms?.locale).toBe('en');
      expect(foundTerms?.title).toBe('English Terms');
    });

    it('should handle empty string locale parameter', async () => {
      const terms = createMockTermsAndConditions({ locale: 'en' });
      await termsRepo.save(terms);

      const foundTerms = await termsRepo.getByTenantId(new UUID(testTenantId), '');

      expect(foundTerms).not.toBeNull();
      expect(foundTerms?.locale).toBe('en');
    });

    it('should not return deleted terms', async () => {
      const terms = createMockTermsAndConditions();
      const savedTerms = await termsRepo.save(terms);

      // Mark as deleted
      await db
        .updateTable('identity.terms_and_conditions')
        .set({ isDeleted: true })
        .where('id', '=', savedTerms.id.attributes.value)
        .execute();

      const foundTerms = await termsRepo.getByTenantId(new UUID(testTenantId));

      expect(foundTerms).toBeNull();
    });

    it('should handle case-insensitive locale matching', async () => {
      const terms = createMockTermsAndConditions({ locale: 'EN' });
      await termsRepo.save(terms);

      const foundTerms = await termsRepo.getByTenantId(new UUID(testTenantId), 'en');

      expect(foundTerms).not.toBeNull();
      expect(foundTerms?.locale).toBe('en');
    });
  });

  describe('entity state management', () => {
    it('should activate and deactivate terms', async () => {
      const terms = createMockTermsAndConditions({ isActive: true });
      const savedTerms = await termsRepo.save(terms);

      // Deactivate
      savedTerms.deactivate(systemUserId);
      const deactivatedTerms = await termsRepo.save(savedTerms);

      expect(deactivatedTerms.isActive).toBe(false);

      // Activate again
      deactivatedTerms.activate(systemUserId);
      const reactivatedTerms = await termsRepo.save(deactivatedTerms);

      expect(reactivatedTerms.isActive).toBe(true);
    });

    it('should update details correctly', async () => {
      const terms = createMockTermsAndConditions();
      const savedTerms = await termsRepo.save(terms);

      const newEffectiveDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days from now

      savedTerms.updateDetails('Updated Title', '<h1>Updated Body</h1>', newEffectiveDate, false, systemUserId);

      const updatedTerms = await termsRepo.save(savedTerms);

      expect(updatedTerms.title).toBe('Updated Title');
      expect(updatedTerms.bodyHtml).toBe('<h1>Updated Body</h1>');
      expect(updatedTerms.effectiveAt.getTime()).toBe(newEffectiveDate.getTime());
      expect(updatedTerms.isActive).toBe(false);
    });
  });

  describe('edge cases and error handling', () => {
    it('should handle special characters in title and body', async () => {
      const terms = createMockTermsAndConditions({
        title: 'Terms & Conditions <with> "quotes" and \'apostrophes\'',
        bodyHtml: '<h1>Test</h1><p>Special chars: &lt; &gt; &amp; &quot; &#39;</p>',
      });

      const savedTerms = await termsRepo.save(terms);

      expect(savedTerms.title).toBe('Terms & Conditions <with> "quotes" and \'apostrophes\'');
      expect(savedTerms.bodyHtml).toBe('<h1>Test</h1><p>Special chars: &lt; &gt; &amp; &quot; &#39;</p>');
    });

    it('should handle very long HTML content', async () => {
      const longHtml = '<p>' + 'Lorem ipsum '.repeat(1000) + '</p>';
      const terms = createMockTermsAndConditions({ bodyHtml: longHtml });

      const savedTerms = await termsRepo.save(terms);

      expect(savedTerms.bodyHtml).toBe(longHtml);
    });

    it('should handle multiple tenants correctly', async () => {
      const tenant1Id = new UUID().attributes.value;
      const tenant2Id = new UUID().attributes.value;

      // Create tenant records for foreign key constraints
      await db
        .insertInto('identity.tenants')
        .values([
          {
            id: tenant1Id,
            name: 'Tenant 1',
            contactEmail: 'tenant1@example.com',
            contactNumber: null,
            address: null,
            externalAuthId: new UUID().attributes.value,
            isActive: true,
            isPublic: false,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            id: tenant2Id,
            name: 'Tenant 2',
            contactEmail: 'tenant2@example.com',
            contactNumber: null,
            address: null,
            externalAuthId: new UUID().attributes.value,
            isActive: true,
            isPublic: false,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
        ])
        .execute();

      const terms1 = createMockTermsAndConditions({ tenantId: tenant1Id, title: 'Tenant 1 Terms' });
      const terms2 = createMockTermsAndConditions({ tenantId: tenant2Id, title: 'Tenant 2 Terms' });

      await termsRepo.save(terms1);
      await termsRepo.save(terms2);

      const foundTerms1 = await termsRepo.getByTenantId(new UUID(tenant1Id));
      const foundTerms2 = await termsRepo.getByTenantId(new UUID(tenant2Id));

      expect(foundTerms1?.title).toBe('Tenant 1 Terms');
      expect(foundTerms2?.title).toBe('Tenant 2 Terms');
    });

    it('should handle unicode characters in content', async () => {
      const terms = createMockTermsAndConditions({
        title: 'Términos y Condiciones 中文 日本語 한국어',
        bodyHtml: '<p>Unicode: ñ ü é ö ß 中文 日本語 한국어 🎉</p>',
      });

      const savedTerms = await termsRepo.save(terms);

      expect(savedTerms.title).toBe('Términos y Condiciones 中文 日本語 한국어');
      expect(savedTerms.bodyHtml).toBe('<p>Unicode: ñ ü é ö ß 中文 日本語 한국어 🎉</p>');
    });

    it('should order by effectiveAt and createdAt when multiple versions have same effectiveAt', async () => {
      const sameDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      const terms1 = createMockTermsAndConditions({
        version: '1.0.0',
        effectiveAt: sameDate,
        title: 'First Created',
      });

      await termsRepo.save(terms1);

      // Wait a bit to ensure different createdAt
      await new Promise(resolve => setTimeout(resolve, 10));

      const terms2 = createMockTermsAndConditions({
        version: '2.0.0',
        effectiveAt: sameDate,
        title: 'Second Created',
      });

      await termsRepo.save(terms2);

      const foundTerms = await termsRepo.getByTenantId(new UUID(testTenantId));

      // Should return the most recently created one
      expect(foundTerms).not.toBeNull();
      expect(foundTerms?.title).toBe('Second Created');
      expect(foundTerms?.version).toBe('2.0.0');
    });
  });

  describe('database integrity', () => {
    it('should create both base record and translation in a single save', async () => {
      const terms = createMockTermsAndConditions();
      const savedTerms = await termsRepo.save(terms);

      // Verify base record exists
      const baseRecord = await db
        .selectFrom('identity.terms_and_conditions')
        .selectAll()
        .where('id', '=', savedTerms.id.attributes.value)
        .executeTakeFirst();

      expect(baseRecord).toBeDefined();
      expect(baseRecord?.tenantId).toBe(testTenantId);

      // Verify translation exists
      const translation = await db
        .selectFrom('identity.terms_and_conditions_translations')
        .selectAll()
        .where('termsAndConditionsId', '=', savedTerms.id.attributes.value)
        .executeTakeFirst();

      expect(translation).toBeDefined();
      expect(translation?.locale).toBe('en');
      expect(translation?.title).toBe('Terms and Conditions');
    });

    it('should update timestamps correctly on update', async () => {
      const terms = createMockTermsAndConditions();
      const savedTerms = await termsRepo.save(terms);

      // Verify initial timestamps are set
      expect(savedTerms.createdAt).toBeInstanceOf(Date);
      expect(savedTerms.updatedAt).toBeInstanceOf(Date);
      expect(savedTerms.createdAt.getTime()).toBeGreaterThan(0);
      expect(savedTerms.updatedAt.getTime()).toBeGreaterThan(0);
      // Initially createdAt and updatedAt should be equal or updatedAt >= createdAt
      expect(savedTerms.updatedAt.getTime()).toBeGreaterThanOrEqual(savedTerms.createdAt.getTime());

      savedTerms.updateContent('New Title', '<p>New content</p>', systemUserId);
      const updatedTerms = await termsRepo.save(savedTerms);

      // Verify that updatedTerms has valid timestamps
      expect(updatedTerms.updatedAt).toBeInstanceOf(Date);
      expect(updatedTerms.updatedAt.getTime()).toBeGreaterThan(0);
      // createdAt should not change on update
      expect(updatedTerms.createdAt.getTime()).toBe(savedTerms.createdAt.getTime());
    });

    it('should handle concurrent saves correctly', async () => {
      const terms1 = createMockTermsAndConditions({ version: '1.0.0' });
      const terms2 = createMockTermsAndConditions({ version: '2.0.0' });

      // Save both concurrently
      const [saved1, saved2] = await Promise.all([termsRepo.save(terms1), termsRepo.save(terms2)]);

      expect(saved1.version).toBe('1.0.0');
      expect(saved2.version).toBe('2.0.0');
      expect(saved1.id.attributes.value).not.toBe(saved2.id.attributes.value);
    });
  });
});
