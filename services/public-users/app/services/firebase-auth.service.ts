import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { ServiceAccount } from 'firebase-admin';
import { ValidationError } from '@intterra/errors';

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

export interface IFirebaseAuthService {
  verifyFirebaseToken(idToken: string): Promise<FirebaseUserProfile>;
}

export class FirebaseAuthService implements IFirebaseAuthService {
  private auth;

  constructor() {
    // Initialize Firebase Admin with service account
    if (!getApps().length) {
      const serviceAccount: ServiceAccount = {
        projectId: process.env.FIREBASE_PROJECT_ID!,
        privateKey: process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, '\n'),
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
      };

      // Validate required environment variables
      this.validateEnvironmentVariables();

      initializeApp({
        credential: cert(serviceAccount)
      });
    }
    
    this.auth = getAuth();
  }

  private validateEnvironmentVariables(): void {
    const requiredVars = [
      'FIREBASE_PROJECT_ID',
      'FIREBASE_PRIVATE_KEY',
      'FIREBASE_CLIENT_EMAIL'
    ];

    const missingVars = requiredVars.filter(varName => !process.env[varName]);
    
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
      const providerData = decodedToken.firebase?.identities || {};
      const providers = Object.keys(providerData);
      
      if (providers.length === 0) {
        throw new ValidationError('No provider information found in token');
      }

      const primaryProvider = providers[0]; // Usually 'apple.com', 'google.com', etc.
      const providerIds = providerData[primaryProvider];
      const providerId = Array.isArray(providerIds) ? providerIds[0] : providerIds;

      // Extract name parts
      const fullName = decodedToken.name || '';
      const nameParts = fullName.split(' ');
      const firstName = decodedToken.given_name || nameParts[0] || '';
      const lastName = decodedToken.family_name || nameParts.slice(1).join(' ') || '';

      return {
        uid: decodedToken.uid,
        email: decodedToken.email || '',
        displayName: fullName,
        firstName,
        lastName,
        provider: primaryProvider,
        picture: decodedToken.picture,
        providerId: providerId || decodedToken.uid
      };
    } catch (error) {
      if (error instanceof ValidationError) {
        throw error;
      }
      
      // Log the actual error for debugging while providing a generic message
      console.error('Firebase token verification failed:', error);
      throw new ValidationError('Invalid or expired Firebase ID token');
    }
  }
}
