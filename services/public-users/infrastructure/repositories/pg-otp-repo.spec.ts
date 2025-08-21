import { describe, it, expect, beforeEach, vi, type MockedFunction } from 'vitest';
import type { Kysely } from 'kysely';
import type { PublicUsersDB } from '../database/database';
import { PgOtpRepository } from './pg-otp-repo';
import { Otp } from '../../domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';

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
  deleteFrom: MockedFunction<any>;
}

describe('PgOtpRepository', () => {
  let mockDb: Kysely<PublicUsersDB>;
  let mockQueryBuilder: MockQueryBuilder;
  let otpRepository: PgOtpRepository;

  const mockUuidValue = '550e8400-e29b-41d4-a716-446655440000';
  const mockUuid = new UUID(mockUuidValue);
  const mockDate = new Date('2025-06-01T10:00:00.000Z');
  const mockExpiryDate = new Date('2025-06-01T12:00:00.000Z');

  // The mock Otp entity should match the structure of your domain entity
  const mockOtp = new Otp(
    {
      email: 'test@example.com',
      otpCode: '123456',
      expiresAt: mockExpiryDate,
      isUsed: false,
    },
    {
      id: mockUuid,
      createdAt: mockDate,
      updatedAt: mockDate,
      createdBy: mockUuid,
      updatedBy: mockUuid,
    },
  );

  // The database row should match what your `reconstructOtp` function expects
  const mockOtpDbRow = {
    id: mockUuidValue,
    email: 'test@example.com',
    otp_code: '123456',
    expires_at: mockExpiryDate.toISOString(),
    is_used: false,
    created_at: mockDate.toISOString(),
    updated_at: mockDate.toISOString(),
    created_by: mockUuidValue,
    updated_by: mockUuidValue,
  };

  beforeEach(() => {
    vi.clearAllMocks();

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
      deleteFrom: vi.fn().mockReturnThis(),
    };

    mockDb = {
      insertInto: vi.fn(() => mockQueryBuilder),
      selectFrom: vi.fn(() => mockQueryBuilder),
      updateTable: vi.fn(() => mockQueryBuilder),
      deleteFrom: vi.fn(() => mockQueryBuilder),
    } as any;

    otpRepository = new PgOtpRepository(mockDb);
  });

  // Since you don't have a dedicated `create` method, we test the `save` method for a new OTP.
  describe('save (create)', () => {
    it('should create a new OTP successfully if it does not exist', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(undefined); // Simulates OTP not found
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(mockOtpDbRow);

      // Act
      const result = await otpRepository.save(mockOtp);

      // Assert
      expect(result).toEqual(mockOtp);
      expect(mockDb.selectFrom).toHaveBeenCalledWith('public_users.otps');
      expect(mockDb.insertInto).toHaveBeenCalledWith('public_users.otps');
      expect(mockQueryBuilder.values).toHaveBeenCalledWith({
        id: mockOtp.id.attributes.value,
        email: mockOtp.attributes.email,
        otp_code: mockOtp.attributes.otpCode,
        expires_at: mockOtp.attributes.expiresAt.toISOString(),
        is_used: mockOtp.attributes.isUsed,
      });
      expect(mockQueryBuilder.returningAll).toHaveBeenCalled();
      expect(mockQueryBuilder.executeTakeFirstOrThrow).toHaveBeenCalled();
    });

    it('should handle database errors during creation', async () => {
      // Arrange
      const dbError = new Error('Database insert failed');
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(undefined);
      mockQueryBuilder.executeTakeFirstOrThrow.mockRejectedValue(dbError);

      // Act & Assert
      await expect(otpRepository.save(mockOtp)).rejects.toThrow('Database insert failed');
    });
  });

  // Test the `save` method for updating an existing OTP
  describe('save (update)', () => {
    it('should update an existing OTP successfully', async () => {
      // Arrange
      const updatedOtp = new Otp(
        {
          ...mockOtp.attributes,
          isUsed: true,
        },
        {
          id: mockOtp.id,
          createdAt: mockOtp.createdAt,
          updatedAt: new Date('2025-06-01T11:00:00.000Z'), // Correctly set the updatedAt here
          createdBy: mockOtp.createdBy,
          updatedBy: mockUuid,
        },
      );
      // The updatedDbRow should mock what the database returns, not what the test expects.
      const updatedDbRow = {
        ...mockOtpDbRow,
        is_used: true,
        updated_at: updatedOtp.updatedAt.toISOString(),
        updated_by: mockUuidValue,
      };
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockOtpDbRow); // Simulates OTP found
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(updatedDbRow);

      // Act
      const result = await otpRepository.save(updatedOtp);

      // Assert
      expect(result).toEqual(updatedOtp);
      expect(mockDb.updateTable).toHaveBeenCalledWith('public_users.otps');
      expect(mockQueryBuilder.set).toHaveBeenCalledWith(
        expect.objectContaining({
          is_used: true,
          updated_at: expect.any(String), // We check for any string, as the exact time is generated at runtime
        }),
      );
      expect(mockQueryBuilder.where).toHaveBeenCalledWith(
        'id',
        '=',
        updatedOtp.id.attributes.value,
      );
    });

    it('should handle database errors during update', async () => {
      // Arrange
      const dbError = new Error('Database update failed');
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockOtpDbRow);
      mockQueryBuilder.executeTakeFirstOrThrow.mockRejectedValue(dbError);

      // Act & Assert
      await expect(otpRepository.save(mockOtp)).rejects.toThrow('Database update failed');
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
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(null);

      const result = await otpRepository.findByEmailAndCode('nonexistent@example.com', '999999');

      expect(result).toBeNull();
    });
  });

  describe('findActiveOtpsByEmail', () => {
    it('should find multiple active OTPs by email', async () => {
      // Arrange
      const mockOtpDbRow2 = {
        ...mockOtpDbRow,
        id: new UUID().attributes.value,
        otp_code: '654321',
      };
      mockQueryBuilder.execute.mockResolvedValue([mockOtpDbRow, mockOtpDbRow2]);

      // Act
      const results = await otpRepository.findActiveOtpsByEmail('test@example.com');

      // Assert
      expect(results).toHaveLength(2);
      expect(results[0]).toEqual(mockOtp);
      expect(results[1].attributes.otpCode).toBe('654321');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('email', '=', 'test@example.com');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('is_used', '=', false);
    });

    it('should return an empty array if no active OTPs are found', async () => {
      mockQueryBuilder.execute.mockResolvedValue([]);

      const results = await otpRepository.findActiveOtpsByEmail('nonexistent@example.com');

      expect(results).toEqual([]);
    });
  });

  describe('findById', () => {
    it('should find an OTP by its UUID', async () => {
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockOtpDbRow);

      const result = await otpRepository.findById(mockUuid);

      expect(result).toEqual(mockOtp);
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('id', '=', mockUuidValue);
    });

    it('should return null if OTP is not found by ID', async () => {
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(null);

      const result = await otpRepository.findById(mockUuid);

      expect(result).toBeNull();
    });
  });

  describe('delete', () => {
    it('should delete an OTP by its UUID', async () => {
      // Arrange
      mockQueryBuilder.execute.mockResolvedValue(undefined);

      // Act
      await otpRepository.deleteById(mockUuid);

      // Assert
      expect(mockDb.deleteFrom).toHaveBeenCalledWith('public_users.otps');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('id', '=', mockUuidValue);
      expect(mockQueryBuilder.execute).toHaveBeenCalled();
    });
  });
});
