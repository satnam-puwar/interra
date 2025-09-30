export interface EventType {
  id: string;
  tenantId: string;
  service: string;
  eventType: string;
  description: string;
  schemaVersion: string;
  jsonSchema?: Record<string, unknown>;
  isActive: boolean;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
}

export interface CreateEventTypeRequest {
  tenantId: string;
  service: string;
  eventType: string;
  description: string;
  schemaVersion: string;
  jsonSchema?: Record<string, unknown> | undefined;
  createdBy: string;
}

export interface EventTypeSearchCriteria {
  tenantId: string;
  service?: string | undefined;
  isActive?: boolean | undefined;
  limit: number;
  cursor?: string | undefined;
}

export interface PaginatedResult<T> {
  data: T[];
  nextCursor?: string;
  hasMore: boolean;
}
