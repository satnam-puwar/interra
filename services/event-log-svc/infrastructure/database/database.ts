import type { EventLogsTable } from './schemas/event-logs-table';
import type { EventTypesTable } from './schemas/event-types-table';

export interface EventLogDatabase {
  'event_log.event_logs': EventLogsTable;
  'event_log.event_types': EventTypesTable;
}
