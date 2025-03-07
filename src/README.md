# `/src`

This directory contains all the source code for the application. It follows a layered (and partly ports-and-adapters) architecture, aiming to keep domain logic, application logic, and infrastructure concerns cleanly separated.

**Key subdirectories**:

- **adapters**: Inbound/outbound adapters for external interactions (e.g., HTTP controllers, external API integrations).
- **application**: Application-level services, data transfer objects (DTOs), and use-case orchestration.
- **config**: Application configuration (e.g., environment variables, configuration files).
- **core**: The domain layer, including entities, value objects, domain services, and interfaces.
- **infrastructure**: Technical and operational details (database connections, repository implementations, etc.).
