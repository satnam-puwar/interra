export interface ExternalauthConfig {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUri?: string;
  apiKey?: string;
}


export function getExternalauthConfig(): ExternalauthConfig {


  const externalauthConfig = {
    baseUrl: process.env.EXTERNALAUTH_BASE_URL ?? 'https://cn-api-sandbox.fusionauth.io',
    clientId: process.env.EXTERNALAUTH_CLIENT_ID ?? 'e68c5482-3ae0-452e-afb9-707e0d1e23e2',
    clientSecret: process.env.EXTERNALAUTH_CLIENT_SECRET ?? 'P0IVn2017f7-dOVBVxEAFMHDCoZMCkp_c5Bki-P1pVg',
    redirectUri: process.env.EXTERNALAUTH_REDIRECT_URI ?? 'http://localhost:3000/api/auth/token',
    apiKey: process.env.EXTERNALAUTH_API_KEY ?? 'qGTaK5lg7SfSGJki6MyKcQ4yJiA3heB1qupBekoJULRKjYAV4lYIQSz2',
  };


  if (!externalauthConfig.baseUrl) {
    throw new Error('baseUrl environment variable is required');
  }

  return externalauthConfig; // Returns the ExternalauthConfig configuration object.
}