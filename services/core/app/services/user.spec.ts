import { describe, it, beforeEach, expect, vi } from 'vitest';
import { UserService } from './user';
import type { User } from '@domain/entities';
import type {
  UserRepository,
  CreateUserPayload,
  UpdateUserPayload,
  CreateOrUpdateUserPayload,
} from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';

function createMockUser(overrides: Partial<User> = {}): User {
  return {
    id: new UUID(),
    email: 'test@example.com',
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    ...overrides,
  } as User;
}

describe('UserService', () => {
  let userRepo: ReturnType<typeof mockUserRepo>;
  let service: UserService;

  function mockUserRepo(): UserRepository {
    return {
      getById: vi.fn(),
      getAll: vi.fn(),
      add: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    } as unknown as UserRepository;
  }

  beforeEach(() => {
    userRepo = mockUserRepo();
    service = new UserService(userRepo);
  });

  it('getUserById returns user if found', async () => {
    const user = createMockUser();
    (userRepo.getById as any).mockResolvedValue(user);
    const result = await service.getUserById(user.id.attributes.value);
    expect(result).toBe(user);
    expect(userRepo.getById).toHaveBeenCalled();
  });

  it('getUserById returns null if not found', async () => {
    (userRepo.getById as any).mockResolvedValue(null);
    const result = await service.getUserById(new UUID().attributes.value);
    expect(result).toBeNull();
  });

  it('getAllUsers returns all users', async () => {
    const users = [createMockUser()];
    (userRepo.getAll as any).mockResolvedValue(users);
    const result = await service.getAllUsers();
    expect(result).toBe(users);
    expect(userRepo.getAll).toHaveBeenCalled();
  });

  it('createUser adds and returns new user', async () => {
    const user = createMockUser();
    (userRepo.add as any).mockResolvedValue(user);
    const payload: CreateUserPayload = { email: user.email } as any;
    const result = await service.createUser(payload);
    expect(result).toBe(user);
    expect(userRepo.add).toHaveBeenCalledWith(payload);
  });

  it('updateUser updates and returns user', async () => {
    const user = createMockUser();
    (userRepo.update as any).mockResolvedValue(user);
    const payload: UpdateUserPayload = { email: user.email } as any;
    const result = await service.updateUser(user.id.attributes.value, payload);
    expect(result).toBe(user);
    expect(userRepo.update).toHaveBeenCalled();
  });

  it('upsertUser creates user if not found', async () => {
    const user = createMockUser();
    (userRepo.getById as any).mockResolvedValueOnce(null);
    service.createUser = vi.fn().mockResolvedValue(user);
    const payload: CreateOrUpdateUserPayload = { email: user.email } as any;
    const result = await service.upsertUser(new UUID().attributes.value, payload);
    expect(service.createUser).toHaveBeenCalledWith(payload);
    expect(result).toBe(user);
  });

  it('upsertUser updates user if found', async () => {
    const user = createMockUser();
    (userRepo.getById as any).mockResolvedValueOnce(user);
    service.updateUser = vi.fn().mockResolvedValue(user);
    const payload: CreateOrUpdateUserPayload = { email: user.email } as any;
    const result = await service.upsertUser(user.id.attributes.value, payload);
    expect(service.updateUser).toHaveBeenCalledWith(user.id.attributes.value, payload);
    expect(result).toBe(user);
  });

  it('deleteUser calls repo.delete', async () => {
    (userRepo.delete as any).mockResolvedValue(undefined);
    await service.deleteUser(new UUID().attributes.value);
    expect(userRepo.delete).toHaveBeenCalled();
  });
});
