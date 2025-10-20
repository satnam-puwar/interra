export interface InvitationGuestTemplateData {
  email: string;
  link: string;
  linkExpiresAt: Date;
}

export interface InvitationEmailTemplate {
  subject: string;
  html: string;
}

export class InvitationGuestTemplate {
  static create(data: InvitationGuestTemplateData): InvitationEmailTemplate {
    const subject = 'Your Intterra Guest Account Invitation';
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
        <h2 style="color: #333;">Intterra Guest Account Invitation</h2>
        <p>You have been invited to access Intterra as a guest user. Please use the following link to complete your registration:</p>
        <div style="text-align: center; margin: 20px 0;">
          <a href="${
            data.link
          }" style="display: inline-block; padding: 12px 24px; background-color: #007bff; color: white; text-decoration: none; border-radius: 5px; font-weight: bold;">Accept Invitation</a>
        </div>
        <p style="color: #666; font-size: 14px;">Or copy and paste this link into your browser:</p>
        <p style="color: #007bff; word-break: break-all;">${data.link}</p>
        <p style="color: #999; font-size: 12px;">This invitation will expire on ${data.linkExpiresAt.toLocaleString()}.</p>
      </div>
    `;

    return { subject, html };
  }
}
