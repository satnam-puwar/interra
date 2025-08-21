import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects'; // Change to regular import

export interface PolicyAttributes {
  type: string;
  version: number;
  language: string;
  title: string;
  content: string;
  lastUpdatedAt: Date;
}

export class Policy extends Entity<PolicyAttributes> {
  static create(
    attributes: {
      type: string;
      language: string;
      title: string;
      content: string;
      version?: number;
    },
    createdBy: UUID,
    updatedBy: UUID, // Add required createdBy parameter
  ): Policy {
    // Domain validation logic
    if (attributes.type.trim().length === 0) {
      throw new Error('Policy type cannot be empty');
    }
    if (attributes.language.trim().length === 0) {
      throw new Error('Policy language cannot be empty');
    }
    if (attributes.title.trim().length === 0) {
      throw new Error('Policy title cannot be empty');
    }
    if (attributes.content.trim().length === 0) {
      throw new Error('Policy content cannot be empty');
    }
    const version = attributes.version ?? 1;
    if (!Number.isInteger(version) || version < 1) {
      throw new Error('Policy version must be a positive integer');
    }
    return new Policy(
      {
        type: attributes.type.trim(),
        version,
        language: attributes.language.trim().toLowerCase(),
        title: attributes.title.trim(),
        content: attributes.content.trim(),
        lastUpdatedAt: new Date(),
      },
      {
        createdBy, // Pass the required createdBy UUID
        updatedBy, // Pass the required createdBy UUID
      },
    );
  }

  get type(): string {
    return this.attributes.type;
  }

  get version(): number {
    return this.attributes.version;
  }

  get language(): string {
    return this.attributes.language;
  }

  get title(): string {
    return this.attributes.title;
  }

  get content(): string {
    return this.attributes.content;
  }

  get lastUpdatedAt(): Date {
    return this.attributes.lastUpdatedAt;
  }
}
