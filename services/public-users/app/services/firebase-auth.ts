import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { ServiceAccount } from 'firebase-admin';
import { ValidationError } from '@intterra/errors';
import type { IFirebaseAuthService } from '@domain/interfaces';

export interface FirebaseUserProfile {
  uid: string;
  email: string;
  displayName?: string;
  firstName?: string;
  lastName?: string;
  provider: string; // 'apple.com', 'google.com', etc.
  picture?: string | undefined;
  providerId: string; // Provider-specific user ID
}

export class FirebaseAuthService implements IFirebaseAuthService {
  private readonly auth;

  constructor() {
    // Initialize Firebase Admin with service account
    if (!getApps().length) {
      const serviceAccount: ServiceAccount = {
        projectId: process.env.FIREBASE_PROJECT_ID!,
        privateKey: process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, '\n'),
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
      };

      // Validate required environment variables
      FirebaseAuthService.validateEnvironmentVariables();

      initializeApp({
        credential: cert(serviceAccount)
      });
    }

    this.auth = getAuth();
  }

  private static validateEnvironmentVariables(): void {
    const requiredVars = [
      'FIREBASE_PROJECT_ID',
      'FIREBASE_PRIVATE_KEY',
      'FIREBASE_CLIENT_EMAIL'
    ];

    // Handle nullable string values explicitly
    const missingVars = requiredVars.filter(varName => {
      const value = process.env[varName];
      return value === undefined || value === null || value.trim() === '';
    });

    if (missingVars.length > 0) {
      throw new ValidationError(`Missing required environment variables: ${missingVars.join(', ')}`);
    }
  }

  public async verifyFirebaseToken(idToken: string): Promise<FirebaseUserProfile> {
    try {
      if (!idToken || typeof idToken !== 'string') {
        throw new ValidationError('Invalid Firebase ID token provided');
      }

      const decodedToken = await this.auth.verifyIdToken(idToken);

      // Extract provider info - Firebase stores provider data in identities
      const providerData = decodedToken.firebase?.identities ?? {};
      const providers = Object.keys(providerData);

      // Fix object value in conditional
      if (providers.length === 0) {
        throw new ValidationError('No provider information found in token');
      }

      const [primaryProvider] = providers; // Usually 'apple.com', 'google.com', etc.
      const providerIds = providerData[primaryProvider];
      // Use array destructuring for providerId
      const [providerId] = Array.isArray(providerIds) ? providerIds : [providerIds];

      // Fix nullable string values explicitly
      const fullName = decodedToken.name?.trim() ?? '';
      const nameParts = fullName.split(' ');
      const firstName = decodedToken.given_name?.trim() ?? nameParts[0] ?? '';
      const lastName = decodedToken.family_name?.trim() ?? nameParts.slice(1).join(' ') ?? '';

      return {
        uid: decodedToken.uid,
        email: decodedToken.email ?? '',
        displayName: fullName,
        firstName,
        lastName,
        provider: primaryProvider,
        picture: decodedToken.picture,
        providerId: providerId ?? decodedToken.uid
      };
    } catch (error) {
      if (error instanceof ValidationError) {
        throw error;
      }

      // Refactor error handling to satisfy ESLint rules
      console.error('Firebase token verification failed:', error instanceof Error ? error.message : error);
      throw new ValidationError('Invalid or expired Firebase ID token');
    }
  }
}