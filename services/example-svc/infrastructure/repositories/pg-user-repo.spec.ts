import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { CoreDB } from '@infrastructure/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { User } from '@domain/entities';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgUserRepo } from '@infrastructure/repositories';
import { NotFoundError } from '@intterra/errors';

describe('PgUserRepo', async () => {
  let db: Kysely<CoreDB>;
  let userRepo: PgUserRepo;
  const snapshot = await setupDatabaseSnapshot();
  const { pgContainer } = snapshot;

  afterAll(async () => {
    await pgContainer.stop();
  });

  afterEach(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await pgContainer.restoreSnapshot();
    db = new Kysely<CoreDB>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
    });
    userRepo = new PgUserRepo(db);
  });

  it('should add a new user', async () => {
    // Arrange
    const userAttrs = { email: 'test@example.com' };

    // Act
    const user = await userRepo.add(userAttrs);

    // Assert
    expect(user).toBeInstanceOf(User);
    expect(user.email).toBe(userAttrs.email);
    expect(user.id).toBeInstanceOf(UUID);
    expect(user.createdAt).toBeInstanceOf(Date);
    expect(user.updatedAt).toBeInstanceOf(Date);
  });

  it('should get all users', async () => {
    // Arrange
    await userRepo.add({ email: 'user1@example.com' });
    await userRepo.add({ email: 'user2@example.com' });

    // Act
    const users = await userRepo.getAll();

    // Assert
    expect(users).toHaveLength(2);
    expect(users[0]).toBeInstanceOf(User);
    expect(users[1]).toBeInstanceOf(User);
    expect(users.map(u => u.email)).toContain('user1@example.com');
    expect(users.map(u => u.email)).toContain('user2@example.com');
  });

  it('should get user by id', async () => {
    // Arrange
    const addedUser = await userRepo.add({ email: 'find@example.com' });

    // Act
    const foundUser = await userRepo.getById(addedUser.id);

    // Assert
    expect(foundUser).not.toBeNull();
    expect(foundUser?.email).toBe('find@example.com');
    expect(foundUser?.id.attributes.value).toBe(addedUser.id.attributes.value);
  });

  it('should return null when getting non-existent user', async () => {
    // Arrange
    const nonExistentId = new UUID();

    // Act
    const user = await userRepo.getById(nonExistentId);

    // Assert
    expect(user).toBeNull();
  });

  it('should update a user', async () => {
    // Arrange
    const addedUser = await userRepo.add({ email: 'original@example.com' });

    // Act
    const updatedUser = await userRepo.update(addedUser.id, { email: 'updated@example.com' });

    // Assert
    expect(updatedUser.email).toBe('updated@example.com');
    expect(updatedUser.id.attributes.value).toBe(addedUser.id.attributes.value);

    // Verify the update persisted
    const retrievedUser = await userRepo.getById(addedUser.id);
    expect(retrievedUser?.email).toBe('updated@example.com');
  });

  it('should throw NotFoundError when updating non-existent user', async () => {
    // Arrange
    const nonExistentId = new UUID();

    // Act & Assert
    await expect(userRepo.update(nonExistentId, { email: 'new@example.com' }))
      .rejects.toThrow(NotFoundError);
  });

  it('should delete a user', async () => {
    // Arrange
    const addedUser = await userRepo.add({ email: 'delete@example.com' });

    // Act
    await userRepo.delete(addedUser.id);

    // Assert
    const retrievedUser = await userRepo.getById(addedUser.id);
    expect(retrievedUser).toBeNull();
  });

  it('should throw NotFoundError when deleting non-existent user', async () => {
    // Arrange
    const nonExistentId = new UUID();

    // Act & Assert
    await expect(userRepo.delete(nonExistentId))
      .rejects.toThrow(NotFoundError);
  });
});