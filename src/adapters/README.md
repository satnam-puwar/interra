# `/src/adapters`

This directory contains **adapters** that connect the application core to the outside world. Adapters translate data and operations between external systems (inbound or outbound) and the internal domain model.

**Subdirectories**:

- **inbound**: Handles requests from external sources (e.g., HTTP, CLI, message queues) and adapts them to the application's internal model.
- **outbound**: Handles communication with external services or APIs (e.g., sending data to third-party services, calling external APIs).
