import { describe, it, expect, beforeEach, vi, type Mocked } from 'vitest';
import { EntraUserService } from './entra'; // Adjust the path as needed
import { ConfigurationError } from '@intterra/errors'; // Assuming this import path
import type { IEntraRepository, EntraCheckUserResponse } from '@domain/interfaces'; // Assuming this import path

// Mock the IEntraRepository dependency
const mockEntraRepository: Mocked<IEntraRepository> = {
  checkUserByEmail: vi.fn(),
  // Add other methods of IEntraRepository if they exist and are used elsewhere
};

// Mock the process.env variables
const mockEnv = {
  'AZURE-TENANT-ID': 'mock_tenant_id',
  'AZURE-CLIENT-ID': 'mock_client_id',
  'AZURE-CLIENT-SECRET': 'mock_client_secret',
};

describe('EntraUserService', () => {
  // Before each test, reset all mocks and set up a clean environment
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset process.env to a known state for each test
    process.env = { ...process.env, ...mockEnv }; // Use a copy of the mock environment
  });

  // --- Constructor Tests ---
  describe('constructor', () => {
    it('should initialize successfully when all environment variables are set', () => {
      // Act & Assert
      // No error should be thrown when creating the service instance
      expect(() => new EntraUserService(mockEntraRepository)).not.toThrow();
    });

    it('should throw ConfigurationError if AZURE-TENANT-ID is not set', () => {
      // Arrange
      delete process.env['AZURE-TENANT-ID'];

      // Act & Assert
      expect(() => new EntraUserService(mockEntraRepository)).toThrow(ConfigurationError);
      expect(() => new EntraUserService(mockEntraRepository)).toThrow(
        'AZURE-TENANT-ID environment variable is not set',
      );
    });

    it('should throw ConfigurationError if AZURE-CLIENT-ID is not set', () => {
      // Arrange
      delete process.env['AZURE-CLIENT-ID'];

      // Act & Assert
      expect(() => new EntraUserService(mockEntraRepository)).toThrow(ConfigurationError);
      expect(() => new EntraUserService(mockEntraRepository)).toThrow(
        'AZURE-CLIENT-ID environment variable is not set',
      );
    });

    it('should throw ConfigurationError if AZURE-CLIENT-SECRET is not set', () => {
      // Arrange
      delete process.env['AZURE-CLIENT-SECRET'];

      // Act & Assert
      expect(() => new EntraUserService(mockEntraRepository)).toThrow(ConfigurationError);
      expect(() => new EntraUserService(mockEntraRepository)).toThrow(
        'AZURE-CLIENT-SECRET environment variable is not set',
      );
    });
  });

  // --- checkUserExists Method Tests ---
  describe('checkUserExists', () => {
    let service: EntraUserService;

    // Initialize the service before running checkUserExists tests
    beforeEach(() => {
      service = new EntraUserService(mockEntraRepository);
    });

    it('should call entraRepo.checkUserByEmail and return its response when user exists', async () => {
      // Arrange
      const testEmail = 'existing.user@example.com';
      // Cast to 'any' temporarily if you cannot immediately update the interface.
      // RECOMMENDED: Update EntraCheckUserResponse interface instead.
      const mockResponse: EntraCheckUserResponse = {
        exists: true,
        userPrincipalName: testEmail,
      } as EntraCheckUserResponse;
      mockEntraRepository.checkUserByEmail.mockResolvedValue(mockResponse);

      // Act
      const result = await service.checkUserExists(testEmail);

      // Assert
      expect(mockEntraRepository.checkUserByEmail).toHaveBeenCalledTimes(1);
      expect(mockEntraRepository.checkUserByEmail).toHaveBeenCalledWith(testEmail);
      expect(result).toEqual(mockResponse);
    });

    it('should call entraRepo.checkUserByEmail and return its response when user does not exist', async () => {
      // Arrange
      const testEmail = 'nonexistent.user@example.com';
      // Cast to 'any' temporarily if you cannot immediately update the interface.
      // RECOMMENDED: Update EntraCheckUserResponse interface instead.
      const mockResponse: EntraCheckUserResponse = {
        exists: false,
        userPrincipalName: undefined,
      } as EntraCheckUserResponse;
      mockEntraRepository.checkUserByEmail.mockResolvedValue(mockResponse);

      // Act
      const result = await service.checkUserExists(testEmail);

      // Assert
      expect(mockEntraRepository.checkUserByEmail).toHaveBeenCalledTimes(1);
      expect(mockEntraRepository.checkUserByEmail).toHaveBeenCalledWith(testEmail);
      expect(result).toEqual(mockResponse);
    });

    it('should re-throw any error thrown by entraRepo.checkUserByEmail', async () => {
      // Arrange
      const testEmail = 'error.user@example.com';
      const mockError = new Error('Entra API connection failed');
      mockEntraRepository.checkUserByEmail.mockRejectedValue(mockError);

      // Act & Assert
      await expect(service.checkUserExists(testEmail)).rejects.toThrow(mockError);
      expect(mockEntraRepository.checkUserByEmail).toHaveBeenCalledTimes(1);
      expect(mockEntraRepository.checkUserByEmail).toHaveBeenCalledWith(testEmail);
    });
  });
});
