import type {
  ITermsAndConditionsService,
  UpsertTermsPayload,
} from '@domain/interfaces/terms-and-conditions-service';
import type { ITermsAndConditionsRepository } from '@domain/interfaces/terms-and-conditions-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { TermsAndConditions } from '@domain/entities/terms-and-conditions';
import { TermsAndConditions as TermsEntity } from '@domain/entities/terms-and-conditions';
import { NotFoundError, ForbiddenError } from '@intterra/errors';

export class TermsAndConditionsService implements ITermsAndConditionsService {
  constructor(private readonly termsRepo: ITermsAndConditionsRepository) {}

  async getLatestTerms(tenantId: UUID, locale?: string): Promise<TermsAndConditions | null> {
    return await this.termsRepo.getByTenantId(tenantId, locale);
  }

  async upsertTerms(payload: UpsertTermsPayload): Promise<TermsAndConditions> {
    const actor = payload.actorId;

    if (payload.id != null) {
      // Attempt to load existing terms
      const existing = await this.termsRepo.getById(payload.id);
      if (!existing) {
        throw new NotFoundError(
          `Terms & Conditions with ID ${payload.id.attributes.value} not found`,
        );
      }

      // Check if this is an update to the same locale or a new locale
      if (existing.locale === payload.locale) {
        existing.updateDetails(
          payload.title,
          payload.bodyHtml,
          payload.effectiveAt,
          payload.isActive,
          actor,
        );
        return await this.termsRepo.save(existing);
      } else {
        const newTranslation = new TermsEntity(
          {
            tenantId: existing.tenantId,
            version: payload.version,
            locale: payload.locale,
            title: payload.title,
            bodyHtml: payload.bodyHtml,
            effectiveAt: payload.effectiveAt,
            isActive: payload.isActive ?? true,
          },
          {
            id: existing.id, // Set the same ID so it links to the same base T&C record
            createdBy: actor,
            updatedBy: actor,
          },
        );
        return await this.termsRepo.save(newTranslation);
      }
    }

    // Create new record when no ID is provided (true create operation)
    const created = TermsEntity.create(
      {
        tenantId: payload.tenantId.attributes.value,
        version: payload.version,
        locale: payload.locale,
        title: payload.title,
        bodyHtml: payload.bodyHtml,
        effectiveAt: payload.effectiveAt,
        isActive: payload.isActive ?? true,
      },
      actor,
      actor,
    );
    return await this.termsRepo.save(created);
  }

  async enableTerms(id: string, tenantId: string, actorId: string): Promise<TermsAndConditions> {
    const termsId = new UUID(id);
    const actor = new UUID(actorId);

    const existing = await this.termsRepo.getById(termsId);
    if (!existing) {
      throw new NotFoundError(`Terms & Conditions with ID ${id} not found`);
    }

    // Validate that the terms belong to the specified tenant
    if (existing.tenantId !== tenantId) {
      throw new ForbiddenError(`Access denied to Terms & Conditions for tenant ${tenantId}`);
    }

    existing.activate(actor);
    return await this.termsRepo.save(existing);
  }

  async disableTerms(id: string, tenantId: string, actorId: string): Promise<TermsAndConditions> {
    const termsId = new UUID(id);
    const actor = new UUID(actorId);

    const existing = await this.termsRepo.getById(termsId);
    if (!existing) {
      throw new NotFoundError(`Terms & Conditions with ID ${id} not found`);
    }

    // Validate that the terms belong to the specified tenant
    if (existing.tenantId !== tenantId) {
      throw new ForbiddenError(`Access denied to Terms & Conditions for tenant ${tenantId}`);
    }

    existing.deactivate(actor);
    return await this.termsRepo.save(existing);
  }
}
