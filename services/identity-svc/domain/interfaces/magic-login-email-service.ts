/**
 * Magic login email service interface.
 * Sends magic login emails to newly created staff members.
 */
export interface IMagicLoginEmailService {
  /**
   * Send a magic login email to a user
   * @param authId - External auth ID of the user
   * @param firstName - User's first name
   * @param lastName - User's last name
   */
  sendMagicLoginEmail(authId: string, firstName: string, lastName: string): Promise<void>;
}
