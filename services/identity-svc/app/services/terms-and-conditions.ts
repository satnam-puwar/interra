import type { ITermsAndConditionsService } from '@domain/interfaces/terms-and-conditions-service';
import type { ITermsAndConditionsRepository } from '@domain/interfaces/terms-and-conditions-repo';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { TermsAndConditions } from '@domain/entities/terms-and-conditions';
import type { TenantTncSettings } from '@domain/entities/tenant-tnc-settings';

export class TermsAndConditionsService implements ITermsAndConditionsService {
  constructor(private readonly termsRepo: ITermsAndConditionsRepository) {}

  async getLatestTerms(tenantId: UUID, locale?: string): Promise<TermsAndConditions | null> {
    return await this.termsRepo.getLatestByTenantId(tenantId, locale);
  }

  async getTermsById(id: UUID): Promise<TermsAndConditions | null> {
    return await this.termsRepo.getById(id);
  }

  async getAllTerms(tenantId?: UUID): Promise<TermsAndConditions[]> {
    return await this.termsRepo.getByTenantId(tenantId);
  }

  async getTenantSettings(tenantId: UUID): Promise<TenantTncSettings | null> {
    return await this.termsRepo.getTenantSettings(tenantId);
  }

  // Legacy methods for backward compatibility
  async getLatestTermsByTenant(
    tenantId: string,
    locale: string = 'en',
  ): Promise<TermsAndConditions | null> {
    const tenantUuid = new UUID(tenantId);
    return await this.getLatestTerms(tenantUuid, locale);
  }

  async getTermsByIdString(id: string): Promise<TermsAndConditions> {
    const termsId = new UUID(id);
    const terms = await this.getTermsById(termsId);
    
    if (!terms) {
      throw new NotFoundError(`Terms and Conditions with ID ${id} not found`);
    }
    
    return terms;
  }

  async getAllTermsByTenant(tenantId: string): Promise<TermsAndConditions[]> {
    const tenantUuid = new UUID(tenantId);
    return await this.getAllTerms(tenantUuid);
  }

  async getTenantTncSettings(tenantId: string): Promise<TenantTncSettings | null> {
    const tenantUuid = new UUID(tenantId);
    return await this.getTenantSettings(tenantUuid);
  }
}
