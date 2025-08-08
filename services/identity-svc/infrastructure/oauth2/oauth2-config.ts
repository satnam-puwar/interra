import { ConfigurationError } from '@intterra/errors';

export interface ExternalauthConfig {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUri?: string;
  apiKey?: string;
}

export function getExternalauthConfig(): ExternalauthConfig {
  if (process.env.EXTERNALAUTH_BASE_URL === undefined) throw new ConfigurationError('EXTERNALAUTH_BASE_URL is required');
  if (process.env.EXTERNALAUTH_CLIENT_ID === undefined) throw new ConfigurationError('EXTERNALAUTH_CLIENT_ID is required');
  if (process.env.EXTERNALAUTH_CLIENT_SECRET === undefined) throw new ConfigurationError('EXTERNALAUTH_CLIENT_SECRET is required');
  if (process.env.EXTERNALAUTH_REDIRECT_URI === undefined) throw new ConfigurationError('EXTERNALAUTH_REDIRECT_URI is required');
  if (process.env.EXTERNALAUTH_API_KEY === undefined) throw new ConfigurationError('EXTERNALAUTH_API_KEY is required');

  const externalauthConfig = {
    baseUrl: process.env.EXTERNALAUTH_BASE_URL,
    clientId: process.env.EXTERNALAUTH_CLIENT_ID,
    clientSecret: process.env.EXTERNALAUTH_CLIENT_SECRET,
    redirectUri: process.env.EXTERNALAUTH_REDIRECT_URI,
    apiKey: process.env.EXTERNALAUTH_API_KEY,
  };

  return externalauthConfig;
}