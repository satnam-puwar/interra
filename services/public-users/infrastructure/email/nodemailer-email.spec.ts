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

  it('should throw when service is set but email missing', () => {
    process.env['NODEMAILER-SERVICE'] = 'gmail';
    process.env['NODEMAILER-PASSWORD'] = 'secret';
    expect(() => new NodemailerEmailService()).toThrow(
      'Nodemailer environment variables are not set.',
    );
  });

  it('should throw when email is set but service missing', () => {
    process.env['NODEMAILER-EMAIL'] = 'user@example.com';
    process.env['NODEMAILER-PASSWORD'] = 'secret';
    expect(() => new NodemailerEmailService()).toThrow(
      'Nodemailer environment variables are not set.',
    );
  });

  it('should throw when password is missing', () => {
    process.env['NODEMAILER-SERVICE'] = 'gmail';
    process.env['NODEMAILER-EMAIL'] = 'user@example.com';
    expect(() => new NodemailerEmailService()).toThrow(
      'Nodemailer environment variables are not set.',
    );
  });

  it('should throw when any env var is empty string', () => {
    process.env['NODEMAILER-SERVICE'] = '';
    process.env['NODEMAILER-EMAIL'] = 'user@example.com';
    process.env['NODEMAILER-PASSWORD'] = 'secret';
    expect(() => new NodemailerEmailService()).toThrow(
      'Nodemailer environment variables are not set.',
    );

    process.env['NODEMAILER-SERVICE'] = 'gmail';
    process.env['NODEMAILER-EMAIL'] = '';
    process.env['NODEMAILER-PASSWORD'] = 'secret';
    expect(() => new NodemailerEmailService()).toThrow(
      'Nodemailer environment variables are not set.',
    );

    process.env['NODEMAILER-SERVICE'] = 'gmail';
    process.env['NODEMAILER-EMAIL'] = 'user@example.com';
    process.env['NODEMAILER-PASSWORD'] = '';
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

  it('should not include unused text property when provided in payload', async () => {
    process.env['NODEMAILER-SERVICE'] = 'gmail';
    process.env['NODEMAILER-EMAIL'] = 'from@example.com';
    process.env['NODEMAILER-PASSWORD'] = 'secret';

    const service = new NodemailerEmailService();
    sendMailMock.mockResolvedValueOnce(undefined);

    await service.sendEmail({
      to: 'x@y.z',
      subject: 'S',
      html: '<p>Hi</p>',
      text: 'Plain text that should not be forwarded',
    } as any);

    const [[callArg]] = sendMailMock.mock.calls;
    expect(callArg.text).toBeUndefined();
  });

  it('should reuse the same transporter across multiple sends (createTransport called once)', async () => {
    process.env['NODEMAILER-SERVICE'] = 'gmail';
    process.env['NODEMAILER-EMAIL'] = 'from@example.com';
    process.env['NODEMAILER-PASSWORD'] = 'secret';

    const service = new NodemailerEmailService();
    sendMailMock.mockResolvedValue(undefined);

    await service.sendEmail({ to: 'a@b.c', subject: '1', html: '<p>1</p>' });
    await service.sendEmail({ to: 'd@e.f', subject: '2', html: '<p>2</p>' });

    expect(createTransportSpy).toHaveBeenCalledTimes(1);
    expect(sendMailMock).toHaveBeenCalledTimes(2);
  });

  it('should reflect updated NODEMAILER-EMAIL value between sends (dynamic from)', async () => {
    process.env['NODEMAILER-SERVICE'] = 'gmail';
    process.env['NODEMAILER-EMAIL'] = 'first@example.com';
    process.env['NODEMAILER-PASSWORD'] = 'secret';

    const service = new NodemailerEmailService();
    sendMailMock.mockResolvedValue(undefined);

    await service.sendEmail({ to: 't@t.t', subject: 'One', html: '<p>1</p>' });

    // Change env AFTER construction
    process.env['NODEMAILER-EMAIL'] = 'second@example.com';
    await service.sendEmail({ to: 't@t.t', subject: 'Two', html: '<p>2</p>' });

    expect(sendMailMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ from: 'first@example.com' }),
    );
    expect(sendMailMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ from: 'second@example.com' }),
    );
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
    try {
      await service.sendEmail({ to: 'to@example.com', subject: 'Subject', html: '<p>Hello</p>' });
    } catch (err: any) {
      expect(err.cause).toBe(rootError);
    }
  });

  it('should support a custom service name (e.g., ses)', () => {
    process.env['NODEMAILER-SERVICE'] = 'ses';
    process.env['NODEMAILER-EMAIL'] = 'aws@example.com';
    process.env['NODEMAILER-PASSWORD'] = 'aws-secret';

    new NodemailerEmailService();
    expect(createTransportSpy).toHaveBeenCalledWith({
      service: 'ses',
      auth: { user: 'aws@example.com', pass: 'aws-secret' },
    });
  });
});
