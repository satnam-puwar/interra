import type { UUID } from '@intterra/shared-domain/value-objects';

export interface PoliciesTable {
  id: UUID;
  type: string;
  version: number;
  language: string;
  title: string;
  content: string;
  last_updated_at: string;
  createdAt: string;
  updatedAt: string;
}
