import type { EventLogsTable } from './schemas/event-logs-table';
import type { EventTypesTable } from './schemas/event-types-table';
import type { RetentionPoliciesTable } from './schemas/retention-policies-table';
import type { PIIAccessLogTable } from './schemas/pii-access-log-table';
import type { PIIClassificationRulesTable } from './schemas/pii-classification-rules-table';
import type { EventLogProcessingTable } from './schemas/event-log-processing-table';
import type { EventAggregationsTable } from './schemas/event-aggregations-table';

export interface EventLogDatabase {
  'event_log.event_logs': EventLogsTable;
  'event_log.event_types': EventTypesTable;
  'event_log.retention_policies': RetentionPoliciesTable;
  'event_log.pii_access_log': PIIAccessLogTable;
  'event_log.pii_classification_rules': PIIClassificationRulesTable;
  'event_log.event_log_processing': EventLogProcessingTable;
  'event_log.event_aggregations': EventAggregationsTable;
}
