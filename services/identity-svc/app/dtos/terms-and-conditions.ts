import type { TermsAndConditions } from '@domain/entities/terms-and-conditions';

export interface TermsAndConditionsDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    version: string;
    locale: string;
    title: string;
    bodyHtml: string;
    effectiveAt: string;
    isActive: boolean;
  };
}

export function transformTermsToDTO(entity: TermsAndConditions): TermsAndConditionsDTO {
  return {
    id: entity.id.attributes.value,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
    createdBy: entity.createdBy.attributes.value,
    updatedBy: entity.updatedBy.attributes.value,
    attributes: {
      tenantId: entity.attributes.tenantId,
      version: entity.attributes.version,
      locale: entity.attributes.locale,
      title: entity.attributes.title,
      bodyHtml: entity.attributes.bodyHtml,
      effectiveAt: entity.attributes.effectiveAt.toISOString(),
      isActive: entity.attributes.isActive,
    },
  };
}
