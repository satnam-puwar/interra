export interface FusionauthConfig {
    baseUrl: string;
    clientId: string;
    clientSecret: string;
    redirectUri?: string;
    apiKey?: string;
}


export function getFusionauthConfig(): FusionauthConfig {


  const fusionauthConfig = {
    baseUrl: process.env.FUSIONAUTH_BASE_URL ?? 'https://cn-api-sandbox.fusionauth.io',
    clientId: process.env.FUSIONAUTH_CLIENT_ID ?? '',
    clientSecret: process.env.FUSIONAUTH_CLIENT_SECRET ?? '',
    redirectUri: process.env.FUSIONAUTH_REDIRECT_URI ?? 'http://localhost:3000/api/auth/callback',
    apiKey: process.env.FUSIONAUTH_API_KEY ?? '',
  };


  if (!fusionauthConfig.baseUrl) {
    throw new Error('baseUrl environment variable is required');
  }

  return fusionauthConfig; // Returns the FusionauthConfig configuration object.
}