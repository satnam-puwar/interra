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
  jsonSchema?: Record<string, unknown>;
  createdBy: string;
}

export interface EventTypeSearchCriteria {
  tenantId: string;
  service?: string;
  isActive?: boolean;
  limit: number;
  cursor?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  nextCursor?: string;
  hasMore: boolean;
}