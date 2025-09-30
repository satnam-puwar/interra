import type { EventLogsTable } from './schemas/event-logs-table';
import type { EventTypesTable } from './schemas/event-types-table';

export interface EventLogDatabase {
  'event_logs': EventLogsTable;
  'event_types': EventTypesTable;
}