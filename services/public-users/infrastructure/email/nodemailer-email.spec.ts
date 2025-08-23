import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NodemailerEmailService } from './nodemailer-email';
import nodemailer from 'nodemailer';

let sendMailMock: ReturnType<typeof vi.fn>;
let createTransportSpy: any;

// Preserve original env
const originalEnv = { ...process.env };

beforeEach(() => {
  // Reset env vars relevant to this service before each test
  delete process.env['NODEMAILER-SERVICE'];
  delete process.env['NODEMAILER-EMAIL'];
  delete process.env['NODEMAILER-PASSWORD'];
  vi.restoreAllMocks();
  sendMailMock = vi.fn();
  createTransportSpy = vi
    .spyOn(nodemailer, 'createTransport')
    .mockReturnValue({ sendMail: sendMailMock } as any);
});

afterEach(() => {
  // Restore any mutated env vars not part of test to avoid leakage
  process.env = { ...originalEnv };
});

describe('NodemailerEmailService', () => {
  it('should throw if required environment variables are missing', () => {
    expect(() => new NodemailerEmailService()).toThrow(
      'Nodemailer environment variables are not set.',
    );
  });

  it('should create a transporter with provided env vars', () => {
    process.env['NODEMAILER-SERVICE'] = 'gmail';
    process.env['NODEMAILER-EMAIL'] = 'test@example.com';
    process.env['NODEMAILER-PASSWORD'] = 'secret';

    new NodemailerEmailService();

    expect(createTransportSpy).toHaveBeenCalledTimes(1);
    expect(createTransportSpy).toHaveBeenCalledWith({
      service: 'gmail',
      auth: { user: 'test@example.com', pass: 'secret' },
    });
  });

  it('should send an email with correct mail options', async () => {
    process.env['NODEMAILER-SERVICE'] = 'gmail';
    process.env['NODEMAILER-EMAIL'] = 'from@example.com';
    process.env['NODEMAILER-PASSWORD'] = 'secret';

    const service = new NodemailerEmailService();
    sendMailMock.mockResolvedValueOnce(undefined);

    await service.sendEmail({
      to: 'to@example.com',
      subject: 'Subject',
      html: '<p>Hello</p>',
    });

    expect(sendMailMock).toHaveBeenCalledTimes(1);
    expect(sendMailMock).toHaveBeenCalledWith({
      from: 'from@example.com',
      to: 'to@example.com',
      subject: 'Subject',
      html: '<p>Hello</p>',
    });
  });

  it('should wrap errors thrown by transporter.sendMail', async () => {
    process.env['NODEMAILER-SERVICE'] = 'gmail';
    process.env['NODEMAILER-EMAIL'] = 'from@example.com';
    process.env['NODEMAILER-PASSWORD'] = 'secret';

    const service = new NodemailerEmailService();

    const rootError = new Error('smtp failed');
    sendMailMock.mockRejectedValueOnce(rootError);

    await expect(
      service.sendEmail({
        to: 'to@example.com',
        subject: 'Subject',
        html: '<p>Hello</p>',
      }),
    ).rejects.toMatchObject({ message: 'Failed to send email.' });
  });
});
