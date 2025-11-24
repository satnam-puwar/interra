import { ConfigurationError } from '@intterra/errors';

export interface ExternalauthConfig {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUri?: string;
  apiKey?: string;
  magicLoginTemplateId: string;
  loginNotificationTemplateId?: string | null;
  passwordResetTemplateId?: string | null;
  superKey: string;
  passwordChangeTemplateId?: string | null;
  accountReenabledTemplateId?: string | null;
  accountDisabledTemplateId?: string | null;
  accountLockCancelEmailTemplateId: string;
  accountLockEndEmailTemplateId: string;
  accountLockModifyEmailTemplateId: string;
  accountLockStartEmailTemplateId: string;
}

export function getExternalauthConfig(): ExternalauthConfig {
  if (process.env.EXTERNALAUTH_BASE_URL === undefined)
    throw new ConfigurationError('EXTERNALAUTH_BASE_URL is required');
  if (process.env.EXTERNALAUTH_CLIENT_ID === undefined)
    throw new ConfigurationError('EXTERNALAUTH_CLIENT_ID is required');
  if (process.env.EXTERNALAUTH_CLIENT_SECRET === undefined)
    throw new ConfigurationError('EXTERNALAUTH_CLIENT_SECRET is required');
  if (process.env.EXTERNALAUTH_REDIRECT_URI === undefined)
    throw new ConfigurationError('EXTERNALAUTH_REDIRECT_URI is required');
  if (process.env.EXTERNALAUTH_API_KEY === undefined) throw new ConfigurationError('EXTERNALAUTH_API_KEY is required');
  if (process.env.MAGIC_LOGIN_TEMPLATE_ID === undefined)
    throw new ConfigurationError('MAGIC_LOGIN_TEMPLATE_ID is required');
  if (process.env.ACCOUNT_LOCK_CANCEL_EMAIL_TEMPLATE_ID === undefined)
    throw new ConfigurationError('ACCOUNT_LOCK_CANCEL_EMAIL_TEMPLATE_ID is required');
  if (process.env.ACCOUNT_LOCK_END_EMAIL_TEMPLATE_ID === undefined)
    throw new ConfigurationError('ACCOUNT_LOCK_END_EMAIL_TEMPLATE_ID is required');
  if (process.env.ACCOUNT_LOCK_MODIFY_EMAIL_TEMPLATE_ID === undefined)
    throw new ConfigurationError('ACCOUNT_LOCK_MODIFY_EMAIL_TEMPLATE_ID is required');
  if (process.env.ACCOUNT_LOCK_START_EMAIL_TEMPLATE_ID === undefined)
    throw new ConfigurationError('ACCOUNT_LOCK_START_EMAIL_TEMPLATE_ID is required');
  if (process.env.EXTERNALAUTH_SUPER_KEY === undefined)
    throw new ConfigurationError('EXTERNALAUTH_SUPER_KEY is required');

  const externalauthConfig = {
    baseUrl: process.env.EXTERNALAUTH_BASE_URL,
    clientId: process.env.EXTERNALAUTH_CLIENT_ID,
    clientSecret: process.env.EXTERNALAUTH_CLIENT_SECRET,
    redirectUri: process.env.EXTERNALAUTH_REDIRECT_URI,
    apiKey: process.env.EXTERNALAUTH_API_KEY,
    magicLoginTemplateId: process.env.MAGIC_LOGIN_TEMPLATE_ID,
    loginNotificationTemplateId: process.env.LOGIN_NOTIFICATION_TEMPLATE_ID ?? null,
    passwordResetTemplateId: process.env.PASSWORD_RESET_TEMPLATE_ID ?? null,
    superKey: process.env.EXTERNALAUTH_SUPER_KEY,
    accountReenabledTemplateId: process.env.ACCOUNT_REENABLED_TEMPLATE_ID ?? null,
    accountDisabledTemplateId: process.env.ACCOUNT_DISABLED_TEMPLATE_ID ?? null,
    accountLockCancelEmailTemplateId: process.env.ACCOUNT_LOCK_CANCEL_EMAIL_TEMPLATE_ID,
    accountLockEndEmailTemplateId: process.env.ACCOUNT_LOCK_END_EMAIL_TEMPLATE_ID,
    accountLockModifyEmailTemplateId: process.env.ACCOUNT_LOCK_MODIFY_EMAIL_TEMPLATE_ID,
    accountLockStartEmailTemplateId: process.env.ACCOUNT_LOCK_START_EMAIL_TEMPLATE_ID,
    passwordChangeTemplateId: process.env.PASSWORD_CHANGE_TEMPLATE_ID ?? null,
  };

  return externalauthConfig;
}
