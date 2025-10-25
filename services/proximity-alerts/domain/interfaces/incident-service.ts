import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CreateIncidentPayload {
  tenantId: UUID;
  name: string;
  description?: string | null;
  location?: string | null;
  radiusMeters: number;
  status: 'active' | 'inactive' | 'resolved';
  incidentCreationTimestamp?: Date;
  endedAt?: Date | null;
  metadata?: Record<string, unknown> | null;
}

export interface UpdateIncidentPayload {
  tenantId?: UUID;
  name?: string;
  description?: string | null;
  location?: string | null;
  radiusMeters?: number;
  status?: 'active' | 'inactive' | 'resolved';
  incidentCreationTimestamp?: Date;
  endedAt?: Date | null;
  metadata?: Record<string, unknown> | null;
}
