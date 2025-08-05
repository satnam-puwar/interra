import type { FirebaseUserProfile } from '@app/services/firebase-auth.service';

export interface IFirebaseAuthService {
  verifyFirebaseToken(idToken: string): Promise<FirebaseUserProfile>;
}

export type { FirebaseUserProfile };
