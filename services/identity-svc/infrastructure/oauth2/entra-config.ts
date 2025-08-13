import { ConfigurationError } from '@intterra/errors';

export interface EntraAuthConfig {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  graphBaseUrl: string;
}

export function getEntraAuthConfig(): EntraAuthConfig {
  if (process.env.AZURE_TENANT_ID === undefined) {
    throw new ConfigurationError('AZURE_TENANT_ID is required');
  }
  if (process.env.AZURE_CLIENT_ID === undefined) {
    throw new ConfigurationError('AZURE_CLIENT_ID is required');
  }
  if (process.env.AZURE_CLIENT_SECRET === undefined) {
    throw new ConfigurationError('AZURE_CLIENT_SECRET is required');
  }
  if (process.env.MS_GRAPH_BASE_URL === undefined) {
    throw new ConfigurationError('MS_GRAPH_BASE_URL is required');
  }

  return {
    tenantId: process.env.AZURE_TENANT_ID,
    clientId: process.env.AZURE_CLIENT_ID,
    clientSecret: process.env.AZURE_CLIENT_SECRET,
    graphBaseUrl: process.env.MS_GRAPH_BASE_URL,
  };
}
