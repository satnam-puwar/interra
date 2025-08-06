import type { FirebaseUserProfile } from '@app/services/firebase-auth';

export interface IFirebaseAuthService {
  verifyFirebaseToken(idToken: string): Promise<FirebaseUserProfile>;
}

export type { FirebaseUserProfile };
