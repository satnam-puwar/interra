import { ConfigurationError } from '@intterra/errors';

export interface ExternalauthConfig {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUri?: string;
  apiKey?: string;
  magicLoginTemplateId?: string | null;
  loginNotificationTemplateId?: string | null;
  passwordResetTemplateId?: string | null;
}

export function getExternalauthConfig(): ExternalauthConfig {
  if (process.env['EXTERNALAUTH-BASE-URL'] === undefined)
    throw new ConfigurationError('EXTERNALAUTH-BASE-URL is required');
  if (process.env['EXTERNALAUTH-CLIENT-ID'] === undefined)
    throw new ConfigurationError('EXTERNALAUTH-CLIENT-ID is required');
  if (process.env['EXTERNALAUTH-CLIENT-SECRET'] === undefined)
    throw new ConfigurationError('EXTERNALAUTH-CLIENT-SECRET is required');
  if (process.env['EXTERNALAUTH-REDIRECT-URI'] === undefined)
    throw new ConfigurationError('EXTERNALAUTH-REDIRECT-URI is required');
  if (process.env['EXTERNALAUTH-API-KEY'] === undefined)
    throw new ConfigurationError('EXTERNALAUTH-API-KEY is required');

  const externalauthConfig = {
    baseUrl: process.env['EXTERNALAUTH-BASE-URL'],
    clientId: process.env['EXTERNALAUTH-CLIENT-ID'],
    clientSecret: process.env['EXTERNALAUTH-CLIENT-SECRET'],
    redirectUri: process.env['EXTERNALAUTH-REDIRECT-URI'],
    apiKey: process.env['EXTERNALAUTH-API-KEY'],
    magicLoginTemplateId: process.env['MAGIC-LOGIN-TEMPLATE-ID'] ?? null,
    loginNotificationTemplateId: process.env['LOGIN-NOTIFICATION-TEMPLATE-ID'] ?? null,
    passwordResetTemplateId: process.env['PASSWORD-RESET-TEMPLATE-ID'] ?? null,
  };

  return externalauthConfig;
}
