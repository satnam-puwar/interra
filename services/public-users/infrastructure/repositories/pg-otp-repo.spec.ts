import { describe, it, expect, beforeEach, vi, type MockedFunction } from 'vitest';
import type { Kysely } from 'kysely';
import type { PublicUsersDB } from '../database/database';
import type { Otp, CreateOtpData } from '../../domain/entities';
import { PgOtpRepository } from './pg-otp-repo';

// Mock Kysely query builder interface
interface MockQueryBuilder {
  insertInto: MockedFunction<any>;
  values: MockedFunction<any>;
  returningAll: MockedFunction<any>;
  executeTakeFirstOrThrow: MockedFunction<any>;
  selectFrom: MockedFunction<any>;
  selectAll: MockedFunction<any>;
  where: MockedFunction<any>;
  orderBy: MockedFunction<any>;
  executeTakeFirst: MockedFunction<any>;
  updateTable: MockedFunction<any>;
  set: MockedFunction<any>;
  execute: MockedFunction<any>;
}

describe('PgOtpRepository', () => {
  let mockDb: Kysely<PublicUsersDB>;
  let mockQueryBuilder: MockQueryBuilder;
  let otpRepository: PgOtpRepository;

  const mockCreateOtpData: CreateOtpData = {
    email: 'test@example.com',
    otpCode: '123456',
    expiresAt: new Date('2025-06-01T12:00:00Z'),
  };

  const mockOtpDbRow = {
    id: '550e8400-e29b-41d4-a716-446655440000',
    email: 'test@example.com',
    otp_code: '123456',
    expires_at: '2025-06-01T12:00:00Z',
    is_used: false,
    created_at: '2025-06-01T10:00:00Z',
    updated_at: '2025-06-01T10:00:00Z',
  };

  const mockOtp: Otp = {
    id: '550e8400-e29b-41d4-a716-446655440000',
    email: 'test@example.com',
    otpCode: '123456',
    expiresAt: new Date('2025-06-01T12:00:00Z'),
    isUsed: false,
    createdAt: new Date('2025-06-01T10:00:00Z'),
    updatedAt: new Date('2025-06-01T10:00:00Z'),
  };

  const mockUsedOtpDbRow = {
    ...mockOtpDbRow,
    is_used: true,
    updated_at: '2025-06-01T11:00:00Z',
  };

  beforeEach(() => {
    // Create mock query builder with chainable methods
    mockQueryBuilder = {
      insertInto: vi.fn().mockReturnThis(),
      values: vi.fn().mockReturnThis(),
      returningAll: vi.fn().mockReturnThis(),
      executeTakeFirstOrThrow: vi.fn(),
      selectFrom: vi.fn().mockReturnThis(),
      selectAll: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn(),
      updateTable: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      execute: vi.fn(),
    };

    // Mock the database instance
    mockDb = {
      insertInto: vi.fn().mockReturnValue(mockQueryBuilder),
      selectFrom: vi.fn().mockReturnValue(mockQueryBuilder),
      updateTable: vi.fn().mockReturnValue(mockQueryBuilder),
    } as any;

    // Create repository instance
    otpRepository = new PgOtpRepository(mockDb);
  });

  describe('create', () => {
    it('should create a new OTP successfully', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(mockOtpDbRow);

      // Act
      const result = await otpRepository.create(mockCreateOtpData);

      // Assert
      expect(result).toEqual(mockOtp);
      expect(mockDb.insertInto).toHaveBeenCalledWith('public_users.otps');
      expect(mockQueryBuilder.values).toHaveBeenCalledWith({
        email: 'test@example.com',
        otp_code: '123456',
        expires_at: '2025-06-01T12:00:00.000Z',
        is_used: false,
      });
      expect(mockQueryBuilder.returningAll).toHaveBeenCalled();
      expect(mockQueryBuilder.executeTakeFirstOrThrow).toHaveBeenCalled();
    });

    it('should handle database errors during creation', async () => {
      // Arrange
      const dbError = new Error('Database insert failed');
      mockQueryBuilder.executeTakeFirstOrThrow.mockRejectedValue(dbError);

      // Act & Assert
      await expect(otpRepository.create(mockCreateOtpData))
        .rejects.toThrow('Database insert failed');
    });

    it('should convert Date to ISO string for database storage', async () => {
      // Arrange
      const customDate = new Date('2025-12-25T15:30:45Z');
      const customOtpData: CreateOtpData = {
        ...mockCreateOtpData,
        expiresAt: customDate,
      };
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(mockOtpDbRow);

      // Act
      await otpRepository.create(customOtpData);

      // Assert
      expect(mockQueryBuilder.values).toHaveBeenCalledWith({
        email: 'test@example.com',
        otp_code: '123456',
        expires_at: '2025-12-25T15:30:45.000Z',
        is_used: false,
      });
    });

    it('should maintain method chaining in create query', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(mockOtpDbRow);

      // Act
      await otpRepository.create(mockCreateOtpData);

      // Assert
      expect(mockDb.insertInto).toHaveBeenCalledWith('public_users.otps');
      expect(mockQueryBuilder.values).toHaveBeenCalled();
      expect(mockQueryBuilder.returningAll).toHaveBeenCalled();
      expect(mockQueryBuilder.executeTakeFirstOrThrow).toHaveBeenCalled();
    });
  });

  describe('findByEmailAndCode', () => {
    it('should find valid OTP by email and code', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockOtpDbRow);

      // Act
      const result = await otpRepository.findByEmailAndCode('test@example.com', '123456');

      // Assert
      expect(result).toEqual(mockOtp);
      expect(mockDb.selectFrom).toHaveBeenCalledWith('public_users.otps');
      expect(mockQueryBuilder.selectAll).toHaveBeenCalled();
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('email', '=', 'test@example.com');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('otp_code', '=', '123456');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('is_used', '=', false);
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('expires_at', '>', expect.any(Date));
      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('created_at', 'desc');
      expect(mockQueryBuilder.executeTakeFirst).toHaveBeenCalled();
    });

    it('should return null when OTP is not found', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(null);

      // Act
      const result = await otpRepository.findByEmailAndCode('nonexistent@example.com', '999999');

      // Assert
      expect(result).toBeNull();
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('email', '=', 'nonexistent@example.com');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('otp_code', '=', '999999');
    });

    it('should return null when OTP is undefined', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(undefined);

      // Act
      const result = await otpRepository.findByEmailAndCode('test@example.com', '123456');

      // Assert
      expect(result).toBeNull();
    });

    it('should handle database errors during search', async () => {
      // Arrange
      const dbError = new Error('Database query failed');
      mockQueryBuilder.executeTakeFirst.mockRejectedValue(dbError);

      // Act & Assert
      await expect(otpRepository.findByEmailAndCode('test@example.com', '123456'))
        .rejects.toThrow('Database query failed');
    });

    it('should use current date for expiration comparison', async () => {
      // Arrange
      const currentDate = new Date();
      vi.useFakeTimers();
      vi.setSystemTime(currentDate);
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockOtpDbRow);

      // Act
      await otpRepository.findByEmailAndCode('test@example.com', '123456');

      // Assert
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('expires_at', '>', currentDate);

      // Cleanup
      vi.useRealTimers();
    });

    it('should filter out used OTPs', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(null);

      // Act
      await otpRepository.findByEmailAndCode('test@example.com', '123456');

      // Assert
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('is_used', '=', false);
    });

    it('should maintain method chaining in search query', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockOtpDbRow);

      // Act
      await otpRepository.findByEmailAndCode('test@example.com', '123456');

      // Assert
      expect(mockQueryBuilder.selectAll).toHaveReturnedWith(mockQueryBuilder);
      expect(mockQueryBuilder.where).toHaveReturnedWith(mockQueryBuilder);
      expect(mockQueryBuilder.orderBy).toHaveReturnedWith(mockQueryBuilder);
    });
  });

  describe('markAsUsed', () => {
    it('should mark OTP as used successfully', async () => {
      // Arrange
      const otpId = '550e8400-e29b-41d4-a716-446655440000';
      mockQueryBuilder.execute.mockResolvedValue(undefined);

      // Act
      await otpRepository.markAsUsed(otpId);

      // Assert
      expect(mockDb.updateTable).toHaveBeenCalledWith('public_users.otps');
      expect(mockQueryBuilder.set).toHaveBeenCalledWith({
        is_used: true,
        updated_at: expect.any(String), // ISO string
      });
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('id', '=', otpId);
      expect(mockQueryBuilder.execute).toHaveBeenCalled();
    });

    it('should use current timestamp for updated_at', async () => {
      // Arrange
      const otpId = '550e8400-e29b-41d4-a716-446655440000';
      const fixedDate = new Date('2025-06-01T15:00:00Z');
      vi.useFakeTimers();
      vi.setSystemTime(fixedDate);
      mockQueryBuilder.execute.mockResolvedValue(undefined);

      // Act
      await otpRepository.markAsUsed(otpId);

      // Assert
      expect(mockQueryBuilder.set).toHaveBeenCalledWith({
        is_used: true,
        updated_at: '2025-06-01T15:00:00.000Z',
      });

      // Cleanup
      vi.useRealTimers();
    });

    it('should handle database errors during update', async () => {
      // Arrange
      const otpId = '550e8400-e29b-41d4-a716-446655440000';
      const dbError = new Error('Database update failed');
      mockQueryBuilder.execute.mockRejectedValue(dbError);

      // Act & Assert
      await expect(otpRepository.markAsUsed(otpId))
        .rejects.toThrow('Database update failed');
    });

    it('should maintain method chaining in update query', async () => {
      // Arrange
      const otpId = '550e8400-e29b-41d4-a716-446655440000';
      mockQueryBuilder.execute.mockResolvedValue(undefined);

      // Act
      await otpRepository.markAsUsed(otpId);

      // Assert
      expect(mockQueryBuilder.set).toHaveReturnedWith(mockQueryBuilder);
      expect(mockQueryBuilder.where).toHaveReturnedWith(mockQueryBuilder);
    });
  });

  describe('mapToOtp (private method)', () => {
    it('should correctly map database row to Otp entity', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(mockOtpDbRow);

      // Act
      const result = await otpRepository.create(mockCreateOtpData);

      // Assert
      expect(result).toEqual({
        id: '550e8400-e29b-41d4-a716-446655440000',
        email: 'test@example.com',
        otpCode: '123456',
        expiresAt: new Date('2025-06-01T12:00:00Z'),
        isUsed: false,
        createdAt: new Date('2025-06-01T10:00:00Z'),
        updatedAt: new Date('2025-06-01T10:00:00Z'),
      });
    });

    it('should convert string dates back to Date objects', async () => {
      // Arrange
      const dbRowWithStringDates = {
        ...mockOtpDbRow,
        expires_at: '2025-06-01T12:00:00.000Z',
        created_at: '2025-06-01T10:00:00.000Z',
        updated_at: '2025-06-01T10:00:00.000Z',
      };
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(dbRowWithStringDates);

      // Act
      const result = await otpRepository.create(mockCreateOtpData);

      // Assert
      expect(result.expiresAt).toBeInstanceOf(Date);
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.updatedAt).toBeInstanceOf(Date);
      expect(result.expiresAt.toISOString()).toBe('2025-06-01T12:00:00.000Z');
    });

    it('should handle used OTP mapping correctly', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockUsedOtpDbRow);

      // Act
      const result = await otpRepository.findByEmailAndCode('test@example.com', '123456');

      // Assert
      expect(result?.isUsed).toBe(true);
      expect(result?.updatedAt).toEqual(new Date('2025-06-01T11:00:00Z'));
    });
  });

  describe('constructor', () => {
    it('should create repository instance with database dependency', () => {
      // Act
      const repo = new PgOtpRepository(mockDb);

      // Assert
      expect(repo).toBeInstanceOf(PgOtpRepository);
    });
  });

  describe('integration scenarios', () => {
    it('should handle complete OTP lifecycle', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(mockOtpDbRow);
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockOtpDbRow);
      mockQueryBuilder.execute.mockResolvedValue(undefined);

      // Act - Create OTP
      const createdOtp = await otpRepository.create(mockCreateOtpData);
      
      // Act - Find OTP
      const foundOtp = await otpRepository.findByEmailAndCode('test@example.com', '123456');
      
      // Act - Mark as used
      await otpRepository.markAsUsed(createdOtp.id);

      // Assert
      expect(createdOtp).toEqual(mockOtp);
      expect(foundOtp).toEqual(mockOtp);
      expect(mockQueryBuilder.executeTakeFirstOrThrow).toHaveBeenCalledTimes(1);
      expect(mockQueryBuilder.executeTakeFirst).toHaveBeenCalledTimes(1);
      expect(mockQueryBuilder.execute).toHaveBeenCalledTimes(1);
    });

    it('should handle multiple search operations with different parameters', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst
        .mockResolvedValueOnce(mockOtpDbRow)
        .mockResolvedValueOnce(null);

      // Act
      const validOtp = await otpRepository.findByEmailAndCode('test@example.com', '123456');
      const invalidOtp = await otpRepository.findByEmailAndCode('test@example.com', '999999');

      // Assert
      expect(validOtp).toEqual(mockOtp);
      expect(invalidOtp).toBeNull();
      expect(mockQueryBuilder.executeTakeFirst).toHaveBeenCalledTimes(2);
    });

    it('should handle edge cases with empty or invalid data', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(null);

      // Act
      const result1 = await otpRepository.findByEmailAndCode('', '123456');
      const result2 = await otpRepository.findByEmailAndCode('test@example.com', '');

      // Assert
      expect(result1).toBeNull();
      expect(result2).toBeNull();
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('email', '=', '');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('otp_code', '=', '');
    });
  });
});
