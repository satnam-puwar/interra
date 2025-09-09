import type {
  ITermsAndConditionsService,
  UpsertTermsPayload,
} from '@domain/interfaces/terms-and-conditions-service';
import type { ITermsAndConditionsRepository } from '@domain/interfaces/terms-and-conditions-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { TermsAndConditions } from '@domain/entities/terms-and-conditions';
import { TermsAndConditions as TermsEntity } from '@domain/entities/terms-and-conditions';

export class TermsAndConditionsService implements ITermsAndConditionsService {
  constructor(private readonly termsRepo: ITermsAndConditionsRepository) {}

  async getLatestTerms(tenantId: UUID, locale?: string): Promise<TermsAndConditions | null> {
    return await this.termsRepo.getLatestByTenantId(tenantId, locale);
  }

  async upsertTerms(payload: UpsertTermsPayload): Promise<TermsAndConditions> {
    const actor = new UUID(payload.actorId);
    const effectiveAt =
      typeof payload.effectiveAt === 'string' ? new Date(payload.effectiveAt) : payload.effectiveAt;

    if (payload.id != null && payload.id !== '') {
      // Attempt to load existing terms
      const existing = await this.termsRepo.getById(new UUID(payload.id));
      if (existing) {
        existing.updateDetails(
          payload.title,
          payload.bodyHtml,
          effectiveAt,
          payload.isActive,
          actor,
        );
        return await this.termsRepo.save(existing);
      }
    }

    // Create new record
    const created =
      payload.id != null && payload.id !== ''
        ? new TermsEntity(
            {
              tenantId: payload.tenantId,
              version: payload.version,
              locale: payload.locale.toLowerCase(),
              title: payload.title,
              bodyHtml: payload.bodyHtml,
              effectiveAt,
              isActive: payload.isActive ?? true,
            },
            {
              id: new UUID(payload.id),
              createdBy: actor,
              updatedBy: actor,
            },
          )
        : TermsEntity.create(
            {
              tenantId: payload.tenantId,
              version: payload.version,
              locale: payload.locale,
              title: payload.title,
              bodyHtml: payload.bodyHtml,
              effectiveAt,
              isActive: payload.isActive ?? true,
            },
            actor,
            actor,
          );
    return await this.termsRepo.save(created);
  }
}
