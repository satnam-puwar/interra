import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface TermsAndConditionsAttributes {
  tenantId: string;
  version: string;
  locale: string;
  title: string;
  bodyHtml: string;
  effectiveAt: Date;
  isActive: boolean;
}

export class TermsAndConditions extends Entity<TermsAndConditionsAttributes> {
  static create(
    attributes: {
      tenantId: string;
      version: string;
      locale: string;
      title: string;
      bodyHtml: string;
      effectiveAt: Date;
      isActive?: boolean;
    },
    createdBy: UUID,
    updatedBy: UUID,
  ): TermsAndConditions {
    return new TermsAndConditions(
      {
        tenantId: attributes.tenantId,
        version: attributes.version,
        locale: attributes.locale.toLowerCase(),
        title: attributes.title,
        bodyHtml: attributes.bodyHtml,
        effectiveAt: attributes.effectiveAt,
        isActive: attributes.isActive ?? true,
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }

  get tenantId(): string {
    return this.attributes.tenantId;
  }

  get version(): string {
    return this.attributes.version;
  }

  get locale(): string {
    return this.attributes.locale;
  }

  get title(): string {
    return this.attributes.title;
  }

  get bodyHtml(): string {
    return this.attributes.bodyHtml;
  }

  get effectiveAt(): Date {
    return this.attributes.effectiveAt;
  }

  get isActive(): boolean {
    return this.attributes.isActive;
  }

  activate(actorId: UUID): void {
    this.attributes.isActive = true;
    this.touch(actorId);
  }

  deactivate(actorId: UUID): void {
    this.attributes.isActive = false;
    this.touch(actorId);
  }

  updateContent(title: string, bodyHtml: string, actorId: UUID): void {
    this.attributes.title = title;
    this.attributes.bodyHtml = bodyHtml;
    this.touch(actorId);
  }

  /**
   * Update multiple details of the Terms & Conditions record in a single operation.
   * This is used by the upsert API when an existing record is being modified.
   */
  updateDetails(
    title: string,
    bodyHtml: string,
    effectiveAt: Date,
    isActive: boolean | undefined,
    actorId: UUID,
  ): void {
    this.attributes.title = title;
    this.attributes.bodyHtml = bodyHtml;
    this.attributes.effectiveAt = effectiveAt;
    if (typeof isActive === 'boolean') {
      this.attributes.isActive = isActive;
    }
    this.touch(actorId);
  }
}
