import { ConfigurationError } from '@intterra/errors';
import type { ServerConfiguration, StorageConfiguration } from '@src/config';
import type { IStorageClient } from '@domain/interfaces';
import { AzureBlobStorageClient } from './storage.azure-blob';
import { MockStorageClient } from './storage.mock';

/**
 * Creates and returns an instance of an `IStorageClient` based on the provided configuration.
 *
 * - If the Azure storage configuration is missing and the environment is production, throws a `ConfigurationError`.
 * - If the Azure storage configuration is missing and not in production, returns a `MockStorageClient` and logs a message.
 * - If the Azure storage configuration is present, returns an `AzureBlobStorageClient` initialized with the provided Azure settings.
 *
 * @param config - The configuration object containing storage and server settings.
 * @param config.storage - The storage configuration, which may include Azure settings.
 * @param config.server - The server configuration, including the `nodeEnv` property.
 * @returns An instance of `IStorageClient` appropriate for the environment and configuration.
 * @throws {ConfigurationError} If Azure storage configuration is missing in a production environment.
 */
export function createStorageClient(config: {
  storage: StorageConfiguration;
  server: ServerConfiguration;
}): IStorageClient {
  let storageClient: IStorageClient;
  if (config.storage.azure == null) {
    if (config.server.nodeEnv === 'production') {
      throw new ConfigurationError('Azure storage configuration is required in production environment');
    }

    storageClient = new MockStorageClient();
    console.info('Using mock storage client');
  } else {
    storageClient = new AzureBlobStorageClient(
      config.storage.azure.azureStorageContainerName,
      config.storage.azure.azureStorageAccountName,
      config.storage.azure.azureStorageConnectionString,
    );
  }

  return storageClient;
}
