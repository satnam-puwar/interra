import { ConfigurationError } from '@intterra/errors';

export interface EntraAuthConfig {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  graphBaseUrl: string;
}

export function getEntraAuthConfig(): EntraAuthConfig {
  if (process.env['AZURE-TENANT-ID'] === undefined) {
    throw new ConfigurationError('AZURE-TENANT-ID is required');
  }
  if (process.env['AZURE-CLIENT-ID'] === undefined) {
    throw new ConfigurationError('AZURE-CLIENT-ID is required');
  }
  if (process.env['AZURE-CLIENT-SECRET'] === undefined) {
    throw new ConfigurationError('AZURE-CLIENT-SECRET is required');
  }
  if (process.env['MS-GRAPH-BASE-URL'] === undefined) {
    throw new ConfigurationError('MS-GRAPH-BASE-URL is required');
  }

  return {
    tenantId: process.env['AZURE-TENANT-ID'],
    clientId: process.env['AZURE-CLIENT-ID'],
    clientSecret: process.env['AZURE-CLIENT-SECRET'],
    graphBaseUrl: process.env['MS-GRAPH-BASE-URL'],
  };
}
