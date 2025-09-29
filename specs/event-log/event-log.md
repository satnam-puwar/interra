I want to create a new service under services. This will be an "event log" service. The purpose of this service will be to manage event logs for the platform. 

The system should have a postgres database with a table to track event logs. At a minimum, the database should track event log entries which contain the following data
* user_id
* tenant_id
* service
* event_type
* event_data (json data specific to the event)
* created_at
* created_by

The table should be indexed for fetching data by user, tenant, and date range.

## Consumers
The system should have a Azure Service Bus consumer that will subscribe to messages for a topic `eventlog.createLogRequest`. This message should include data for user_id, tenant_id, event_type, event_data, servcie, and other required data. The system should use this topic subscription so it can save a record in the database.

## API Surface

The system should expose a REST API that will include endpoints for the following actions
* Health
* Get events - endpoint to allow callers to search for event logs by user_id, tenant_id, service, event_type, and date range.

