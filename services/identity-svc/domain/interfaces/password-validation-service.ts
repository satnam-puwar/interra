export interface PasswordValidationResult {
  isValid: boolean;
  errors: string[];
}

export interface ValidationPolicy {
  minLength: number;
  maxLength: number | undefined;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSpecialChar: boolean;
}
