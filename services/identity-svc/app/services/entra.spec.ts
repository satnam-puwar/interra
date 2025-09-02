import { describe, it, expect, beforeEach, vi, type Mocked } from 'vitest';
import { EntraUserService } from './entra'; // Adjust path
import type { IEntraRepository, EntraCheckUserResponse } from '@domain/interfaces'; // Adjust path

// Mock the IEntraRepository dependency
const mockEntraRepository: Mocked<IEntraRepository> = {
  checkUserByEmail: vi.fn(),
  // Add other methods of IEntraRepository if they exist
};

describe('EntraUserService', () => {
  let service: EntraUserService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new EntraUserService(mockEntraRepository);
  });

  // --- checkUserExists Method Tests ---
  describe('checkUserExists', () => {
    it('should call entraRepo.checkUserByEmail and return its response when user exists', async () => {
      // Arrange
      const testEmail = 'existing.user@example.com';
      const mockResponse: EntraCheckUserResponse = {
        exists: true,
        email: testEmail,
      };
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
