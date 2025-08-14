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

