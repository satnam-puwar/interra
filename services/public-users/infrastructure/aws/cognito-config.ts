// CognitoConfig: Represents the configuration required for AWS Cognito integration.
export interface CognitoConfig {
  region: string; // AWS region where Cognito is hosted.
  userPoolId: string; // Cognito User Pool ID.
  clientId: string; // Cognito Client ID.
  clientSecret?: string; // Optional Cognito Client Secret for enhanced security.
  identityPoolId?: string; // Optional Cognito Identity Pool ID for federated identities.
}

// getCognitoConfig: Retrieves the Cognito configuration from environment variables.
// Throws an error if required environment variables are missing.
export function getCognitoConfig(): CognitoConfig {
  // const config = {
  //   region: process.env.AWS_REGION ?? 'ap-south-1', // Default region if AWS_REGION is not set.
  //   userPoolId: process.env.COGNITO_USER_POOL_ID ?? '', // Cognito User Pool ID from environment variables.
  //   clientId: process.env.COGNITO_CLIENT_ID ?? '', // Cognito Client ID from environment variables.
  //   clientSecret: process.env.COGNITO_CLIENT_SECRET ?? '', // Cognito Client Secret from environment variables.
  //   identityPoolId: process.env.COGNITO_IDENTITY_POOL_ID ?? '', // CID ID from environment variables.
  // };

  // for testing

  const config = {
    region: process.env.AWS_REGION ?? 'ap-south-1', // Default region if AWS_REGION is not set.
    userPoolId: process.env.COGNITO_USER_POOL_ID ?? 'ap-south-1_q29c8jWqG', // Cognito User Pool ID from environment variables.
    clientId: process.env.COGNITO_CLIENT_ID ?? '4cjbuubcnlt630flg2ao58olm4', // Cognito Client ID from environment variables.
    clientSecret: process.env.COGNITO_CLIENT_SECRET ?? '1vt89hi3vmf5pouopnheof26vbm2vmcjefifkjaqcct6t8keolft', // Cognito Client Secret from environment variables.
    identityPoolId: process.env.COGNITO_IDENTITY_POOL_ID ?? 'ap-south-1:664ceaaf-8dc8-4d00-a8dd-87eff004abe2', // Cognito Identity Pool ID from environment variables.
  };

  // Validate that required environment variables are set.
  if (!config.userPoolId) {
    console.log("process.env.COGNITO_USER_POOL_ID==>", process.env.COGNITO_USER_POOL_ID);
    console.log("config==>", config);
    throw new Error('COGNITO_USER_POOL_ID environment variable is required');
  }

  if (!config.clientId) {
    throw new Error('COGNITO_CLIENT_ID environment variable is required');
  }

  return config; // Returns the Cognito configuration object.
}