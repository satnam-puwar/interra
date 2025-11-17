export interface InvitationGuestTemplateData {
  email: string;
  link: string;
  linkExpiresAt: Date;
}

export interface GuestEmailVerificationData {
  email: string;
  link: string;
}

export interface IInvitationNotifier {
  sendGuestInvitation(templateData: InvitationGuestTemplateData): Promise<void>;
  sendGuestUserEmailVerification(data: GuestEmailVerificationData): Promise<void>;
}
