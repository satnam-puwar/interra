import { initializeApp, cert, getApps } from 'firebase-admin/app';
import type { Auth } from 'firebase-admin/auth';
import { getAuth } from 'firebase-admin/auth';
import type { ServiceAccount } from 'firebase-admin';
import { ConfigurationError, ValidationError } from '@intterra/errors';
import type { FirebaseUserProfile, IFirebaseAuthService } from '@domain/interfaces';

export class FirebaseAuthService implements IFirebaseAuthService {
  protected auth: Auth;

  constructor() {
    FirebaseAuthService.validateEnvironmentVariables();

    if (!getApps().length) {
      const serviceAccount: ServiceAccount = {
        projectId: process.env.FIREBASE_PROJECT_ID!,
        privateKey: process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, '\n'),
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
      };

      initializeApp({
        credential: cert(serviceAccount),
      });
    }

    this.auth = getAuth();
  }

  public static validateEnvironmentVariables(): void {
    // required environment variables
    const requiredVariables: string[] = [
      'FIREBASE_PROJECT_ID',
      'FIREBASE_PRIVATE_KEY',
      'FIREBASE_CLIENT_EMAIL',
    ];

    const missingVars = requiredVariables.filter(name => {
      const v = process.env[name];
      return typeof v !== 'string' || v?.trim() === '';
    });

    if (missingVars.length > 0) {
      throw new ConfigurationError(
        `Missing required environment variables: ${missingVars.join(', ')}`,
      );
    }
  }

  public async verifyFirebaseToken(idToken: string): Promise<FirebaseUserProfile> {
    try {
      if (!idToken || typeof idToken !== 'string') {
        throw new ValidationError('Invalid Firebase ID token provided');
      }

      const decodedToken = await this.auth.verifyIdToken(idToken);
      const providerData = decodedToken.firebase?.identities ?? {};
      const providers = Object.keys(providerData);

      if (providers.length === 0) {
        throw new ValidationError('No provider information found in token');
      }

      const [primaryProvider] = providers;
      const providerIds = providerData[primaryProvider];
      const [providerId] = Array.isArray(providerIds) ? providerIds : [providerIds];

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
        providerId: providerId ?? decodedToken.uid,
      };
    } catch (error) {
      if (error instanceof ValidationError) {
        throw error;
      }

      throw new ValidationError('Invalid or expired Firebase ID token');
    }
  }
}
