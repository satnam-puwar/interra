import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface TermsAndConditionsTable extends EntityTable {
  tenantId: string;
  version: string;
  effectiveAt: Generated<Date>;
  isActive: Generated<boolean>;
  isDeleted: Generated<boolean>;
}

export interface TermsAndConditionsTranslationsTable extends EntityTable {
  termsAndConditionsId: string;
  locale: Generated<string>;
  title: string;
  bodyHtml: string;
}
