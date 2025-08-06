# Identity Service Architecture Refactoring Specification

## **Overview**
This specification outlines the refactoring needed to align the Identity Service with proper Domain-Driven Design (DDD) and Hexagonal Architecture principles. The main issue is that repositories are currently responsible for creating entities, when they should only handle persistence concerns.

## **Current Problem**
- Repositories create entities via `add()` methods
- Application services bypass entity creation logic
- Domain validation is scattered between layers
- Violates DDD principle of "entities should be created in the domain layer"

## **Target Architecture Flow**
1. **Inbound Adapters** → Create DTOs from HTTP requests
2. **Application Services** → Create entities using domain factories/constructors, then save via repository
3. **Repositories** → Only handle persistence (save/update/retrieve existing entities)

---

## **Required Changes**

### **1. Repository Interface Changes**

#### **Current Interfaces to Modify:**

**File: `/services/identity-svc/domain/interfaces/user-repo.ts`**
```typescript
// CHANGE FROM:
export interface IUserRepository {
  add(user: AddUserRequest): Promise<User>;
  // ... other methods
}

// CHANGE TO:
export interface IUserRepository {
  save(user: User): Promise<User>;           // Save entity (handles both insert and update)
  getById(id: UUID): Promise<User | null>;
  getByAuthId(id: UUID): Promise<User | null>;
  getByEmail(email: string): Promise<User | null>;
  getByUsername(username: string): Promise<User | null>;
  delete(id: UUID): Promise<void>;
}
```

**File: `/services/identity-svc/domain/interfaces/tenant-repo.ts`**
```typescript
// CHANGE FROM:
export interface ITenantRepository {
  add(attrs: AddTenantRequest): Promise<Tenant>;
  // ... other methods
}

// CHANGE TO:
export interface ITenantRepository {
  save(tenant: Tenant): Promise<Tenant>;     // Save entity (handles both insert and update)
  getById(id: UUID): Promise<Tenant | null>;
  getByName(tenantName: string): Promise<Tenant | null>;
  enableModuleForTenant(input: EnableModuleRequest): Promise<void>;
  getTenantModules(id: UUID): Promise<ModuleInfo[]>;
  setTenantModuleStatus(tenantId: UUID, moduleId: UUID, status: boolean): Promise<void>;
  searchTenantsWithModules(searchText: string): Promise<TenantWithModules[]>;
  delete(id: UUID): Promise<void>;
}
```

### **2. Domain Entity Factory Methods**

#### **Add Static Factory Methods to Entities:**

**File: `/services/identity-svc/domain/entities/user.ts`**
```typescript
export class User extends Entity<UserAttributes> {
  // Existing methods...

  // ADD: Static factory method for creating new users
  static create(
    attributes: {
      authId: UUID;
      tenantId: UUID;
      firstName: string;
      middleName?: string | null;
      lastName: string;
      email: string;
      username: string;
      isActive?: boolean;
    },
    createdBy: UUID
  ): User {
    // Domain validation logic here
    if (!attributes.email.includes('@')) {
      throw new Error('Invalid email format');
    }
    
    if (attributes.firstName.trim().length === 0) {
      throw new Error('First name cannot be empty');
    }

    return new User(
      {
        authId: attributes.authId,
        tenantId: attributes.tenantId,
        firstName: attributes.firstName.trim(),
        middleName: attributes.middleName?.trim() || null,
        lastName: attributes.lastName.trim(),
        email: attributes.email.toLowerCase().trim(),
        username: attributes.username.trim(),
        isActive: attributes.isActive ?? true,
      },
      {
        createdBy,
        // id, createdAt, updatedAt will be auto-generated
      }
    );
  }
}
```

**File: `/services/identity-svc/domain/entities/tenant.ts`**
```typescript
export class Tenant extends Entity<TenantAttributes> {
  // Existing methods...

  // ADD: Static factory method for creating new tenants
  static create(
    attributes: {
      name: string;
      contactEmail: string;
      contactNumber?: string | null;
      address?: string | null;
      isActive?: boolean;
    },
    createdBy: UUID
  ): Tenant {
    // Domain validation logic here
    if (!attributes.contactEmail.includes('@')) {
      throw new Error('Invalid contact email format');
    }
    
    if (attributes.name.trim().length === 0) {
      throw new Error('Tenant name cannot be empty');
    }

    return new Tenant(
      {
        name: attributes.name.trim(),
        contactEmail: attributes.contactEmail.toLowerCase().trim(),
        contactNumber: attributes.contactNumber?.trim() || null,
        address: attributes.address?.trim() || null,
        isActive: attributes.isActive ?? true,
      },
      {
        createdBy,
      }
    );
  }
}
```

### **3. Repository Implementation Changes**

#### **File: `/services/identity-svc/infrastructure/repositories/pg-user-repo.ts`**

**Changes Required:**
- Remove `add()` method
- Add unified `save()` method for both new and existing entities
- Entity reconstruction happens in infrastructure layer, not domain

```typescript
// Helper function for reconstructing entities (INFRASTRUCTURE LAYER)
function reconstructUser(userData: {
  id: string;
  authId: string;
  tenantId: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  email: string;
  username: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}): User {
  return new User(
    {
      authId: new UUID(userData.authId),
      tenantId: new UUID(userData.tenantId),
      firstName: userData.firstName,
      middleName: userData.middleName,
      lastName: userData.lastName,
      email: userData.email,
      username: userData.username,
      isActive: userData.isActive,
    },
    {
      id: new UUID(userData.id),
      createdAt: userData.createdAt,
      updatedAt: userData.updatedAt,
      createdBy: new UUID(userData.createdBy),
    }
  );
}

export class PgUserRepo implements IUserRepository {
  // REMOVE: add() method

  // ADD: Unified save method (handles both insert and update)
  async save(user: User): Promise<User> {
    // Check if user exists by checking if it has a database-generated timestamp
    const existingUser = await this._client
      .selectFrom('identity.users')
      .where('id', '=', user.id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (existingUser) {
      // UPDATE existing user
      const updated = await this._client
        .updateTable('identity.users')
        .set({
          firstName: user.attributes.firstName,
          middleName: user.attributes.middleName,
          lastName: user.attributes.lastName,
          email: user.attributes.email,
          username: user.attributes.username,
          isActive: user.attributes.isActive,
          updatedAt: new Date(),
        })
        .where('id', '=', user.id.attributes.value)
        .returningAll()
        .executeTakeFirstOrThrow();

      return reconstructUser(updated);
    } else {
      // INSERT new user
      const inserted = await this._client
        .insertInto('identity.users')
        .values({
          id: user.id.attributes.value,
          authId: user.attributes.authId.attributes.value,
          tenantId: user.attributes.tenantId.attributes.value,
          firstName: user.attributes.firstName,
          middleName: user.attributes.middleName,
          lastName: user.attributes.lastName,
          email: user.attributes.email,
          username: user.attributes.username,
          isActive: user.attributes.isActive,
          createdBy: user.createdBy.attributes.value,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      return reconstructUser(inserted);
    }
  }

  // UPDATE existing get methods to use reconstructUser helper
  async getById(id: UUID): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return user ? reconstructUser(user) : null;
  }

  // ... other get methods updated similarly
}
```

#### **File: `/services/identity-svc/infrastructure/repositories/pg-tenant-repo.ts`**

**Similar changes to PgUserRepo:**
- Remove `add()` method
- Add unified `save()` method that handles both insert and update
- Entity reconstruction happens in infrastructure layer (helper function like `reconstructTenant()`)
- Update all get methods to use the reconstruction helper

### **4. Application Service Changes**

#### **File: `/services/identity-svc/app/services/user.ts`**

```typescript
export class UserService implements IUserService {
  constructor(private readonly userRepo: IUserRepository) { }

  async createUser(payload: CreateUserPayload): Promise<User> {
    // CREATE entity in domain layer
    const user = User.create(
      {
        authId: new UUID(payload.authId),
        tenantId: new UUID(payload.tenantId),
        firstName: payload.firstName,
        middleName: payload.middleName,
        lastName: payload.lastName,
        email: payload.email,
        username: payload.username,
        isActive: payload.isActive,
      },
      new UUID(payload.createdBy)
    );

    // SAVE via repository
    return this.userRepo.save(user);
  }

  async updateUser(id: string, updates: UpdateUserPayload): Promise<User> {
    const uuid = new UUID(id);
    
    // GET existing entity
    const existingUser = await this.userRepo.getById(uuid);
    if (!existingUser) {
      throw new NotFoundError(`User with ID ${id} not found`);
    }

    // UPDATE entity using domain methods
    if (updates.firstName || updates.lastName || updates.middleName !== undefined) {
      existingUser.updateName(
        updates.firstName ?? existingUser.attributes.firstName,
        updates.middleName ?? existingUser.attributes.middleName,
        updates.lastName ?? existingUser.attributes.lastName
      );
    }

    // SAVE updated entity (same method handles update)
    return this.userRepo.save(existingUser);
  }

  async setUserStatus(id: string, status: boolean): Promise<User> {
    const uuid = new UUID(id);
    
    const existingUser = await this.userRepo.getById(uuid);
    if (!existingUser) {
      throw new NotFoundError(`User with ID ${id} not found`);
    }

    // Use domain methods
    if (status) {
      existingUser.activate();
    } else {
      existingUser.deactivate();
    }

    return this.userRepo.save(existingUser);
  }
}
```

#### **File: `/services/identity-svc/app/services/tenant.ts`**

```typescript
export class TenantService implements ITenantService {
  // ... existing constructor

  async createTenant(payload: TenantPayload): Promise<TenantDTO> {
    // CREATE entity in domain layer
    const tenant = Tenant.create(
      {
        name: payload.name,
        contactEmail: payload.contactEmail,
        contactNumber: payload.contactNumber ?? null,
        address: payload.address ?? null,
        isActive: true,
      },
      new UUID(payload.createdBy)
    );

    // SAVE via repository
    const savedTenant = await this.tenantRepository.save(tenant);

    // Continue with module enabling and user creation logic...
    if (payload.modules?.length > 0) {
      await Promise.all(
        payload.modules.map(async moduleId =>
          this.tenantRepository.enableModuleForTenant({
            tenantId: savedTenant.id,
            moduleId: new UUID(moduleId),
            enabledBy: new UUID(payload.createdBy),
          })
        )
      );
    }

    // Create external auth user
    const externalauthUser = await this.externalAuthRepository.createAuthExternalUser({
      email: payload.initialAdmin.email,
      password: payload.initialAdmin.temporaryPassword,
      firstName: payload.initialAdmin.firstName,
      lastName: payload.initialAdmin.lastName,
    });

    // CREATE user entity
    const adminUser = User.create(
      {
        authId: new UUID(externalauthUser.authId),
        tenantId: savedTenant.id,
        firstName: payload.initialAdmin.firstName,
        lastName: payload.initialAdmin.lastName,
        email: payload.initialAdmin.email,
        username: payload.initialAdmin.username,
        middleName: null,
        isActive: true,
      },
      new UUID(payload.createdBy)
    );

    // SAVE user
    await this.userRepository.save(adminUser);

    return transformTenantToDTO(savedTenant);
  }

  async updateTenant(id: string, updates: UpdateTenantPayload): Promise<Tenant> {
    const uuid = new UUID(id);
    
    const existingTenant = await this.tenantRepository.getById(uuid);
    if (!existingTenant) {
      throw new NotFoundError(`Tenant with ID ${id} not found`);
    }

    // Use domain methods for updates
    if (updates.name) {
      existingTenant.renameTenant(updates.name);
    }

    if (updates.contactEmail || updates.contactNumber !== undefined || updates.address !== undefined) {
      existingTenant.updateContactDetails(
        updates.contactEmail ?? existingTenant.attributes.contactEmail,
        updates.contactNumber ?? existingTenant.attributes.contactNumber,
        updates.address ?? existingTenant.attributes.address
      );
    }

    if (updates.isActive !== undefined) {
      if (updates.isActive) {
        existingTenant.activate();
      } else {
        existingTenant.deactivate();
      }
    }

    return this.tenantRepository.save(existingTenant);
  }
}
```

### **5. Remove Deprecated Types**

#### **Files to Update:**
- Remove `AddUserRequest` type from `/services/identity-svc/domain/interfaces/user-repo.ts`
- Remove `AddTenantRequest` type from `/services/identity-svc/domain/interfaces/tenant-repo.ts`

### **6. Test Updates Required**

#### **File: `/services/identity-svc/infrastructure/repositories/pg-tenant-repo.spec.ts`**

**Changes Needed:**
- Update all test cases to use new `save()` method instead of `add()`
- Update helper functions to create entities using `Tenant.create()`
- Update assertion patterns to match new flow

```typescript
// Example of updated test:
describe('save', () => {
  it('should save a new tenant', async () => {
    // CREATE entity using domain factory
    const tenant = Tenant.create(
      {
        name: 'Test Tenant',
        contactEmail: 'contact@test.com',
        address: '123 Test St',
        contactNumber: '1234567890',
        isActive: true,
      },
      new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479')
    );

    // SAVE via repository
    const savedTenant = await tenantRepo.save(tenant);

    expect(savedTenant).toBeInstanceOf(Tenant);
    expect(savedTenant.attributes.name).toBe('Test Tenant');
    expect(savedTenant.attributes.contactEmail).toBe('contact@test.com');
    expect(savedTenant.id).toBeInstanceOf(UUID);
    expect(savedTenant.createdAt).toBeInstanceOf(Date);
    expect(savedTenant.updatedAt).toBeInstanceOf(Date);
  });

  it('should update an existing tenant', async () => {
    // CREATE and save initial tenant
    const tenant = Tenant.create(
      {
        name: 'Original Name',
        contactEmail: 'original@test.com',
        address: null,
        contactNumber: null,
        isActive: true,
      },
      new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479')
    );
    
    const savedTenant = await tenantRepo.save(tenant);
    
    // MODIFY entity using domain methods
    savedTenant.renameTenant('Updated Name');
    
    // SAVE updated entity (same method)
    const updatedTenant = await tenantRepo.save(savedTenant);
    
    expect(updatedTenant.attributes.name).toBe('Updated Name');
    expect(updatedTenant.id.attributes.value).toBe(savedTenant.id.attributes.value);
  });
});
```

---

## **Updated Implementation Order**

1. **Add factory methods to entities** (User, Tenant) - **Domain layer only**
2. **Update repository interfaces** (remove add, single save method)
3. **Update repository implementations** (unified save, entity reconstruction in infrastructure)
4. **Update application services** to use entity factories and single save method
5. **Update all test files** to use new patterns
6. **Remove deprecated types** and clean up

---

## **Key Corrections Made**

1. **Single `save()` method** - Handles both insert and update logic
2. **No database leakage to domain** - Entity reconstruction happens in infrastructure layer
3. **Repositories return entities** - Not DTOs (DTOs are for boundary crossing only)
4. **Proper layer separation** - Domain doesn't know about database concerns

---

## **Benefits of This Corrected Refactoring**

1. **Add factory methods to entities** (User, Tenant)
2. **Update repository interfaces** (remove add, add save/update)
3. **Update repository implementations** 
4. **Update application services** to use entity factories
5. **Update all test files** to use new patterns
6. **Remove deprecated types** and clean up

---

## **Benefits of This Refactoring**

1. **Proper DDD separation** - Entity creation logic is in the domain layer
2. **Centralized validation** - All business rules are enforced in entity factories
3. **Cleaner repository pattern** - Repositories only handle persistence
4. **Better testability** - Entity creation can be tested independently
5. **Consistency** - All services follow the same pattern
6. **Maintainability** - Business logic is centralized and easier to modify

---

## **Validation**

After implementation, the flow should be:
1. **HTTP Controller** → Creates DTO from request
2. **Application Service** → Uses `Entity.create()` factory methods
3. **Domain Entity** → Validates and creates itself
4. **Repository** → Only saves/updates/retrieves entities
5. **Database** → Stores the entity data

This aligns perfectly with DDD and Hexagonal Architecture principles.
