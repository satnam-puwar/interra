import type { TermsAndConditions } from '@domain/entities/terms-and-conditions';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface ITermsAndConditionsService {
  getLatestTerms(tenantId: UUID, locale?: string): Promise<TermsAndConditions | null>;
  upsertTerms(payload: UpsertTermsPayload): Promise<TermsAndConditions>;
  enableTerms(id: string, tenantId: string, actorId: string): Promise<TermsAndConditions>;
  disableTerms(id: string, tenantId: string, actorId: string): Promise<TermsAndConditions>;
}

export interface UpsertTermsPayload {
  id?: UUID; // if provided, attempt update; otherwise create
  tenantId: UUID;
  version: string;
  locale: string;
  title: string;
  bodyHtml: string;
  effectiveAt: Date;
  isActive?: boolean;
  actorId: UUID; // user performing the change
}
