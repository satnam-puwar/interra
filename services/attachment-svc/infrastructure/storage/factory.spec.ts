import { ConfigurationError } from '@intterra/errors';
import type { ServerConfiguration, StorageConfiguration } from '@src/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AzureBlobStorageClient } from './storage.azure-blob';
import { createStorageClient } from './factory';
import { MockStorageClient } from './storage.mock';

// Mock the storage client classes
vi.mock('./storage.azure-blob');
vi.mock('./storage.mock');

describe('createStorageClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset console.info mock
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
  });

  describe('when azure configuration is provided', () => {
    it('should create AzureBlobStorageClient with correct parameters', () => {
      // Arrange
      const config = {
        storage: {
          azure: {
            azureStorageAccountName: 'testaccount',
            azureStorageContainerName: 'testcontainer',
            azureStorageConnectionString: 'DefaultEndpointsProtocol=https;AccountName=test;',
          },
        } as StorageConfiguration,
        server: {
          port: 3004,
          nodeEnv: 'development',
        } as ServerConfiguration,
      };

      // Act
      createStorageClient(config);

      // Assert
      expect(AzureBlobStorageClient).toHaveBeenCalledWith(
        'testcontainer',
        'testaccount',
        'DefaultEndpointsProtocol=https;AccountName=test;',
      );
      expect(AzureBlobStorageClient).toHaveBeenCalledTimes(1);
      expect(MockStorageClient).not.toHaveBeenCalled();
    });

    it('should create AzureBlobStorageClient in production environment', () => {
      // Arrange
      const config = {
        storage: {
          azure: {
            azureStorageAccountName: 'prodaccount',
            azureStorageContainerName: 'prodcontainer',
            azureStorageConnectionString: 'DefaultEndpointsProtocol=https;AccountName=prod;',
          },
        } as StorageConfiguration,
        server: {
          port: 3004,
          nodeEnv: 'production',
        } as ServerConfiguration,
      };

      // Act
      createStorageClient(config);

      // Assert
      expect(AzureBlobStorageClient).toHaveBeenCalledWith(
        'prodcontainer',
        'prodaccount',
        'DefaultEndpointsProtocol=https;AccountName=prod;',
      );
      expect(AzureBlobStorageClient).toHaveBeenCalledTimes(1);
    });

    it('should return IStorageClient instance when azure is configured', () => {
      // Arrange
      const mockAzureClient = { uploadFile: vi.fn(), deleteFile: vi.fn() };
      vi.mocked(AzureBlobStorageClient).mockReturnValue(mockAzureClient as any);

      const config = {
        storage: {
          azure: {
            azureStorageAccountName: 'testaccount',
            azureStorageContainerName: 'testcontainer',
            azureStorageConnectionString: 'connection-string',
          },
        } as StorageConfiguration,
        server: {
          port: 3004,
          nodeEnv: 'development',
        } as ServerConfiguration,
      };

      // Act
      const result = createStorageClient(config);

      // Assert
      expect(result).toBe(mockAzureClient);
    });
  });

  describe('when azure configuration is not provided', () => {
    describe('in non-production environments', () => {
      it('should create MockStorageClient in development environment', () => {
        // Arrange
        const config = {
          storage: {
            mock: { isMock: true },
          } as StorageConfiguration,
          server: {
            port: 3004,
            nodeEnv: 'development',
          } as ServerConfiguration,
        };

        // Act
        createStorageClient(config);

        // Assert
        expect(MockStorageClient).toHaveBeenCalledTimes(1);
        expect(AzureBlobStorageClient).not.toHaveBeenCalled();
        expect(console.info).toHaveBeenCalledWith('Using mock storage client');
      });

      it('should create MockStorageClient in test environment', () => {
        // Arrange
        const config = {
          storage: {
            mock: { isMock: true },
          } as StorageConfiguration,
          server: {
            port: 3004,
            nodeEnv: 'test',
          } as ServerConfiguration,
        };

        // Act
        createStorageClient(config);

        // Assert
        expect(MockStorageClient).toHaveBeenCalledTimes(1);
        expect(AzureBlobStorageClient).not.toHaveBeenCalled();
      });

      it('should create MockStorageClient in staging environment', () => {
        // Arrange
        const config = {
          storage: {
            mock: { isMock: true },
          } as StorageConfiguration,
          server: {
            port: 3004,
            nodeEnv: 'staging',
          } as ServerConfiguration,
        };

        // Act
        createStorageClient(config);

        // Assert
        expect(MockStorageClient).toHaveBeenCalledTimes(1);
        expect(AzureBlobStorageClient).not.toHaveBeenCalled();
      });

      it('should return IStorageClient instance when mock is configured', () => {
        // Arrange
        const mockStorageClient = { uploadFile: vi.fn(), deleteFile: vi.fn() };
        vi.mocked(MockStorageClient).mockReturnValue(mockStorageClient as any);

        const config = {
          storage: {
            mock: { isMock: true },
          } as StorageConfiguration,
          server: {
            port: 3004,
            nodeEnv: 'development',
          } as ServerConfiguration,
        };

        // Act
        const result = createStorageClient(config);

        // Assert
        expect(result).toBe(mockStorageClient);
      });

      it('should log info message when using mock storage', () => {
        // Arrange
        const config = {
          storage: {
            mock: { isMock: true },
          } as StorageConfiguration,
          server: {
            port: 3004,
            nodeEnv: 'development',
          } as ServerConfiguration,
        };

        // Act
        createStorageClient(config);

        // Assert
        expect(console.info).toHaveBeenCalledWith('Using mock storage client');
        expect(console.info).toHaveBeenCalledTimes(1);
      });
    });

    describe('in production environment', () => {
      it('should throw ConfigurationError when azure config is missing in production', () => {
        // Arrange
        const config = {
          storage: {
            mock: { isMock: true },
          } as StorageConfiguration,
          server: {
            port: 3004,
            nodeEnv: 'production',
          } as ServerConfiguration,
        };

        // Act & Assert
        expect(() => createStorageClient(config)).toThrow(ConfigurationError);
        expect(() => createStorageClient(config)).toThrow(
          'Azure storage configuration is required in production environment',
        );
      });

      it('should not create any storage client when throwing error in production', () => {
        // Arrange
        const config = {
          storage: {
            mock: { isMock: true },
          } as StorageConfiguration,
          server: {
            port: 3004,
            nodeEnv: 'production',
          } as ServerConfiguration,
        };

        // Act & Assert
        expect(() => createStorageClient(config)).toThrow();
        expect(MockStorageClient).not.toHaveBeenCalled();
        expect(AzureBlobStorageClient).not.toHaveBeenCalled();
      });

      it('should throw error before logging mock message in production', () => {
        // Arrange
        const config = {
          storage: {
            mock: { isMock: true },
          } as StorageConfiguration,
          server: {
            port: 3004,
            nodeEnv: 'production',
          } as ServerConfiguration,
        };

        // Act & Assert
        expect(() => createStorageClient(config)).toThrow();
        expect(console.info).not.toHaveBeenCalledWith('Using mock storage client');
      });
    });
  });

  describe('edge cases', () => {
    it('should handle azure config with undefined connectionString', () => {
      // Arrange
      const config = {
        storage: {
          azure: {
            azureStorageAccountName: 'testaccount',
            azureStorageContainerName: 'testcontainer',
            azureStorageConnectionString: undefined,
          },
        } as StorageConfiguration,
        server: {
          port: 3004,
          nodeEnv: 'development',
        } as ServerConfiguration,
      };

      // Act
      createStorageClient(config);

      // Assert
      expect(AzureBlobStorageClient).toHaveBeenCalledWith('testcontainer', 'testaccount', undefined);
    });

    it('should handle empty strings in azure configuration', () => {
      // Arrange
      const config = {
        storage: {
          azure: {
            azureStorageAccountName: '',
            azureStorageContainerName: '',
            azureStorageConnectionString: '',
          },
        } as StorageConfiguration,
        server: {
          port: 3004,
          nodeEnv: 'development',
        } as ServerConfiguration,
      };

      // Act
      createStorageClient(config);

      // Assert
      expect(AzureBlobStorageClient).toHaveBeenCalledWith('', '', '');
    });

    it('should handle case-sensitive nodeEnv values', () => {
      // Arrange - uppercase PRODUCTION
      const config = {
        storage: {
          mock: { isMock: true },
        } as StorageConfiguration,
        server: {
          port: 3004,
          nodeEnv: 'PRODUCTION',
        } as ServerConfiguration,
      };

      // Act - should create mock client (case-sensitive check means 'PRODUCTION' !== 'production')
      createStorageClient(config);

      // Assert
      expect(MockStorageClient).toHaveBeenCalledTimes(1);
    });

    it('should handle azure config with only accountName set', () => {
      // Arrange
      const config = {
        storage: {
          azure: {
            azureStorageAccountName: 'onlyaccount',
            azureStorageContainerName: 'container',
            azureStorageConnectionString: undefined,
          },
        } as StorageConfiguration,
        server: {
          port: 3004,
          nodeEnv: 'development',
        } as ServerConfiguration,
      };

      // Act
      createStorageClient(config);

      // Assert
      expect(AzureBlobStorageClient).toHaveBeenCalledWith('container', 'onlyaccount', undefined);
      expect(MockStorageClient).not.toHaveBeenCalled();
    });
  });

  describe('configuration priority', () => {
    it('should prefer azure config over mock when both could be present', () => {
      // Arrange - azure config takes priority
      const config = {
        storage: {
          azure: {
            azureStorageAccountName: 'account',
            azureStorageContainerName: 'container',
            azureStorageConnectionString: 'connection',
          },
        } as StorageConfiguration,
        server: {
          port: 3004,
          nodeEnv: 'development',
        } as ServerConfiguration,
      };

      // Act
      createStorageClient(config);

      // Assert
      expect(AzureBlobStorageClient).toHaveBeenCalled();
      expect(MockStorageClient).not.toHaveBeenCalled();
    });

    it('should check nodeEnv only when azure config is missing', () => {
      // Arrange - mock config with production env should throw
      const config = {
        storage: {
          mock: { isMock: true },
        } as StorageConfiguration,
        server: {
          port: 3004,
          nodeEnv: 'production',
        } as ServerConfiguration,
      };

      // Act & Assert
      expect(() => createStorageClient(config)).toThrow(ConfigurationError);
    });
  });
});
