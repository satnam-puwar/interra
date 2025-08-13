

// AuthResponse: Represents the response from  after authentication.
export interface AuthResponse {
  accessToken: string; // Access token for authentication.
  refreshToken: string; // Refresh token for renewing authentication.
}