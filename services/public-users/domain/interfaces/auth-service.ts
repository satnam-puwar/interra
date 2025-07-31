// CognitoUser: Represents a user in Cognito with associated attributes.
export interface CognitoUser {
  cognitoId: string; // Unique identifier for the user in Cognito.
  email: string; // User's email address.
  emailVerified: boolean; // Indicates whether the user's email is verified.
  username: string; // Username associated with the user in Cognito.
  attributes: Record<string, string>; // Additional attributes of the user stored in Cognito.
}

// CognitoAuthResponse: Represents the response from Cognito after authentication.
export interface CognitoAuthResponse {
  accessToken: string; // Access token for authentication.
  idToken: string; // ID token for authentication.
  refreshToken: string; // Refresh token for renewing authentication.
  cognitoUser: CognitoUser; // Details of the authenticated Cognito user.
}

// IAuthService: Interface defining methods for interacting with Cognito authentication services.
export interface IAuthService {

  // registerWithCognito: Registers a new user in Cognito.
  // Accepts user details such as email, password, name, and other attributes.
  // Returns the Cognito ID of the user and a flag indicating if email verification is required.
  registerWithCognito(email: string, password: string, firstName: string, lastName: string,
    userName: string, address: string, gender: string, agencies: string[]):
  Promise<{ cognitoId: string; requiresVerification: boolean }>;

  // loginWithCognito: Authenticates a user in Cognito using email and password.
  // Returns authentication tokens and the Cognito user details.
  loginWithCognito(email: string, password: string): Promise<CognitoAuthResponse>;

  // verifyUserWithCognito: Verifies a user's account in Cognito using a confirmation code.
  // Accepts the username and confirmation code as parameters.
  verifyUserWithCognito(userName: string, confirmationCode: string): Promise<void>;
}