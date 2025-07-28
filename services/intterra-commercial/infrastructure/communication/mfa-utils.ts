// import { SmsClient } from '@azure/communication-sms';
// import { EmailClient } from '@azure/communication-email';

// const smsClient = new SmsClient(process.env.ACS_CONNECTION_STRING!);
// const emailClient = new EmailClient(process.env.ACS_CONNECTION_STRING!);

// export function generateMfaCode(): string {
//   return Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit code
// }

// export async function sendMfaSms(to: string, code: string): Promise<void> {
//   await smsClient.send({
//     from: process.env.ACS_SMS_SENDER_PHONE!,
//     to: [to],
//     message: `Your verification code is: ${code}`,
//   });
// }

// export async function sendMfaEmail(to: string, code: string): Promise<void> {
//   await emailClient.beginSend({
//     senderAddress: process.env.ACS_EMAIL_SENDER!,
//     content: {
//       subject: 'Your verification code',
//       plainText: `Your verification code is: ${code}`,
//     },
//     recipients: {
//       to: [{ address: to }],
//     },
//   });
//   return;
// }
