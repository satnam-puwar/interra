# `/src/domain`

This directory holds the **domain layer**, which encapsulates the business logic and rules of your application. It should be free of external or infrastructure-specific details.

**Subdirectories**:

- **services**: Services containing domain-specific logic that doesn't naturally belong in a single entity.
- **entities**: Domain entities representing core business concepts with unique identities.
- **interfaces**: Domain-specific interfaces that define contracts within the domain model (e.g., repository interfaces).
- **value-objects**: Immutable objects that define domain concepts without identity.
