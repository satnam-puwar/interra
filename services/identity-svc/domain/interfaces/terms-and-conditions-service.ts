import type { TermsAndConditions } from '@domain/entities/terms-and-conditions';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface ITermsAndConditionsService {
  getLatestTerms(tenantId: UUID, locale?: string): Promise<TermsAndConditions | null>;
  upsertTerms(payload: UpsertTermsPayload): Promise<TermsAndConditions>;
}

export interface UpsertTermsPayload {
  id?: string; // if provided, attempt update; otherwise create
  tenantId: string;
  version: string;
  locale: string;
  title: string;
  bodyHtml: string;
  effectiveAt: Date | string;
  isActive?: boolean;
  actorId: string; // user performing the change
}
