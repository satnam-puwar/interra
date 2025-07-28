import {
  CognitoIdentityProviderClient,
  SignUpCommand,
  ConfirmSignUpCommand,
  InitiateAuthCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import crypto from 'crypto';
import type { IAuthService, CognitoUser, CognitoAuthResponse } from '@domain/interfaces';
import type { CognitoConfig } from './cognito-config';
import { getCognitoConfig } from './cognito-config';

export class CognitoAuthService implements IAuthService {
  private readonly client: CognitoIdentityProviderClient;
  private readonly config: CognitoConfig;
  private readonly jwtVerifier: any;

  // Constructor initializes the CognitoAuthService with AWS Cognito configuration and client.
  constructor() {
    this.config = getCognitoConfig();
    this.client = new CognitoIdentityProviderClient({
      region: this.config.region,
    });
    this.jwtVerifier = CognitoJwtVerifier.create({
      userPoolId: this.config.userPoolId,
      tokenUse: 'id',
      clientId: this.config.clientId,
    });
  }

  // generateSecretHash: Generates a secret hash for Cognito requests using the client secret.
  private generateSecretHash(username: string): string | undefined {
    if (this.config.clientSecret === null || this.config.clientSecret === undefined || this.config.clientSecret === '') return undefined;

    return crypto
      .createHmac('SHA256', this.config.clientSecret)
      .update(username + this.config.clientId)
      .digest('base64');
  }

  // registerWithCognito: Registers a new user in Cognito.
  // Accepts user details and sends a SignUpCommand to Cognito.
  // Returns the Cognito ID and a flag indicating if email verification is required.
  async registerWithCognito(
    email: string,
    password: string,
    firstName: string,
    lastName: string,
    userName: string,
    address: string,
    gender: string,
    agencies: string[],
  ): Promise<{ cognitoId: string; requiresVerification: boolean }> {
    try {
      const nameFormatted = `${firstName} ${lastName}`;
      const command = new SignUpCommand({
        ClientId: this.config.clientId,
        Username: userName,
        Password: password,
        SecretHash: this.generateSecretHash(userName),
        UserAttributes: [
          { Name: 'email', Value: email },
          { Name: 'given_name', Value: firstName },
          { Name: 'family_name', Value: lastName },
          { Name: 'address', Value: address },
          { Name: 'gender', Value: gender },
          { Name: 'name', Value: nameFormatted },
          { Name: 'custom:agencies', Value: agencies.join(',') },
        ],
      });

      const response = await this.client.send(command);

      return {
        cognitoId: response.UserSub!,
        requiresVerification: response.UserConfirmed === false,
      };
    } catch (error: any) {
      // Handle specific Cognito errors during registration.
      if (error.name === 'UsernameExistsException') {
        throw new Error('User with this email already exists or username is taken.');
      }
      if (error.name === 'InvalidPasswordException') {
        throw new Error('Password does not meet requirements');
      }
      throw new Error(`Registration failed: ${error.message}`);
    }
  }

  // loginWithCognito: Authenticates a user in Cognito using email and password.
  // Sends an InitiateAuthCommand and returns authentication tokens and user details.
  async loginWithCognito(email: string, password: string): Promise<CognitoAuthResponse> {
    try {
      const command = new InitiateAuthCommand({
        ClientId: this.config.clientId,
        AuthFlow: 'USER_PASSWORD_AUTH',
        AuthParameters: {
          USERNAME: email,
          PASSWORD: password,
          SECRET_HASH: this.generateSecretHash(email) ?? '',
        },
      });

      const response = await this.client.send(command);

      if (!response.AuthenticationResult) {
        throw new Error('Authentication failed');
      }

      const { AccessToken: accessToken, IdToken: idToken, RefreshToken: refreshToken } = response.AuthenticationResult;

      // Validate the presence of authentication tokens.
      if (accessToken === null || accessToken === undefined || accessToken === '') {
        throw new Error('Incomplete authentication response: Access Token is missing or empty');
      }
      if (idToken === null || idToken === undefined || idToken === '') {
        throw new Error('Incomplete authentication response: ID Token is missing or empty');
      }
      if (refreshToken === null || refreshToken === undefined || refreshToken === '') {
        throw new Error('Incomplete authentication response: Refresh Token is missing or empty');
      }

      const cognitoUser = await this.getUserFromToken(idToken);

      return {
        accessToken,
        idToken,
        refreshToken,
        cognitoUser,
      };
    } catch (error: any) {
      // Handle specific Cognito errors during login.
      if (error.name === 'NotAuthorizedException') {
        throw new Error('Invalid credentials or user not verified');
      }
      if (error.name === 'UserNotConfirmedException') {
        throw new Error('Please verify your email before logging in');
      }
      throw new Error(`Login failed: ${error.message}`);
    }
  }

  // verifyUserWithCognito: Verifies a user's account in Cognito using a confirmation code.
  // Sends a ConfirmSignUpCommand to Cognito.
  async verifyUserWithCognito(userName: string, confirmationCode: string): Promise<void> {
    try {
      const command = new ConfirmSignUpCommand({
        ClientId: this.config.clientId,
        Username: userName,
        ConfirmationCode: confirmationCode,
        SecretHash: this.generateSecretHash(userName),
      });

      await this.client.send(command);
    } catch (error: any) {
      // Handle specific Cognito errors during verification.
      console.log("err---->", error);
      if (error.name === 'CodeMismatchException') {
        throw new Error('Invalid confirmation code');
      }
      if (error.name === 'ExpiredCodeException') {
        throw new Error('Confirmation code has expired');
      }
      throw new Error(`Email verification failed: ${error.message}`);
    }
  }

  // validateCognitoToken: Validates a Cognito token using the JWT verifier.
  // Returns the Cognito user details if the token is valid, or null otherwise.
  async validateCognitoToken(token: string): Promise<CognitoUser | null> {
    try {
      const payload = await this.jwtVerifier.verify(token);

      return {
        cognitoId: payload.sub,
        email: payload.email,
        emailVerified: payload.email_verified === true,
        username: payload['cognito:username'] ?? '',
        attributes: {
          firstName: payload.given_name ?? '',
          lastName: payload.family_name ?? '',
        },
      };
    } catch {
      return null;
    }
  }

  // getUserFromToken: Retrieves the Cognito user details from an ID token.
  // Validates the token and throws an error if invalid.
  private async getUserFromToken(idToken: string): Promise<CognitoUser> {
    const user = await this.validateCognitoToken(idToken);
    if (!user) {
      throw new Error('Invalid token');
    }
    return user;
  }
}