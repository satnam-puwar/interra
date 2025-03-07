# `/src/application`

This directory contains the **application layer**, which orchestrates use cases and application workflows. It is where the high-level operations of the system are defined, coordinating domain logic and infrastructure.

**Subdirectories**:

- **contracts**: Interfaces or definitions that describe how the application layer communicates with external layers (could also include boundary interfaces for inbound/outbound).
- **dtos**: Data Transfer Objects used to move data between layers, often received or returned by adapters.
- **services**: Application services (or use-case services) that coordinate domain operations and handle application-specific logic (e.g., transaction handling, calling domain services, etc.).
