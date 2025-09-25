import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NodemailerEmailService } from './nodemailer-email';
import nodemailer from 'nodemailer';

let sendMailMock: ReturnType<typeof vi.fn>;
let createTransportSpy: any;

beforeEach(() => {
  // Reset env vars relevant to this service before each test
  vi.restoreAllMocks();
  sendMailMock = vi.fn();
  createTransportSpy = vi
    .spyOn(nodemailer, 'createTransport')
    .mockReturnValue({ sendMail: sendMailMock } as any);
});

afterEach(() => {
  // Restore any mutated env vars not part of test to avoid leakage
  vi.unstubAllEnvs();
});

describe('NodemailerEmailService', () => {
  it('should throw if required environment variables are missing', () => {
    expect(() => new NodemailerEmailService()).toThrow(
      'Nodemailer environment variables are not set.',
    );
  });

  it('should throw when service is set but email missing', () => {
    vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
    vi.stubEnv('NODEMAILER_PASSWORD', 'secret');
    expect(() => new NodemailerEmailService()).toThrow(
      'Nodemailer environment variables are not set.',
    );
  });

  it('should throw when email is set but service missing', () => {
    vi.stubEnv('NODEMAILER_EMAIL', 'user@example.com');
    vi.stubEnv('NODEMAILER_PASSWORD', 'secret');
    expect(() => new NodemailerEmailService()).toThrow(
      'Nodemailer environment variables are not set.',
    );
  });

  it('should throw when password is missing', () => {
    vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
    vi.stubEnv('NODEMAILER_EMAIL', 'user@example.com');
    expect(() => new NodemailerEmailService()).toThrow(
      'Nodemailer environment variables are not set.',
    );
  });

  it('should throw when any env var is empty string', () => {
    vi.stubEnv('NODEMAILER_SERVICE', '');
    vi.stubEnv('NODEMAILER_EMAIL', 'user@example.com');
    vi.stubEnv('NODEMAILER_PASSWORD', 'secret');
    expect(() => new NodemailerEmailService()).toThrow(
      'Nodemailer environment variables are not set.',
    );

    vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
    vi.stubEnv('NODEMAILER_EMAIL', '');
    vi.stubEnv('NODEMAILER_PASSWORD', 'secret');
    expect(() => new NodemailerEmailService()).toThrow(
      'Nodemailer environment variables are not set.',
    );

    vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
    vi.stubEnv('NODEMAILER_EMAIL', 'user@example.com');
    vi.stubEnv('NODEMAILER_PASSWORD', '');
    expect(() => new NodemailerEmailService()).toThrow(
      'Nodemailer environment variables are not set.',
    );
  });

  it('should create a transporter with provided env vars', () => {
    vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
    vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
    vi.stubEnv('NODEMAILER_PASSWORD', 'secret');

    new NodemailerEmailService();

    expect(createTransportSpy).toHaveBeenCalledTimes(1);
    expect(createTransportSpy).toHaveBeenCalledWith({
      service: 'gmail',
      auth: { user: 'test@example.com', pass: 'secret' },
    });
  });

  it('should send an email with correct mail options', async () => {
    vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
    vi.stubEnv('NODEMAILER_EMAIL', 'from@example.com');
    vi.stubEnv('NODEMAILER_PASSWORD', 'secret');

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
    vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
    vi.stubEnv('NODEMAILER_EMAIL', 'from@example.com');
    vi.stubEnv('NODEMAILER_PASSWORD', 'secret');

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
    vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
    vi.stubEnv('NODEMAILER_EMAIL', 'from@example.com');
    vi.stubEnv('NODEMAILER_PASSWORD', 'secret');

    const service = new NodemailerEmailService();
    sendMailMock.mockResolvedValue(undefined);

    await service.sendEmail({ to: 'a@b.c', subject: '1', html: '<p>1</p>' });
    await service.sendEmail({ to: 'd@e.f', subject: '2', html: '<p>2</p>' });

    expect(createTransportSpy).toHaveBeenCalledTimes(1);
    expect(sendMailMock).toHaveBeenCalledTimes(2);
  });

  it('should reflect updated NODEMAILER_EMAIL value between sends (dynamic from)', async () => {
    vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
    vi.stubEnv('NODEMAILER_EMAIL', 'first@example.com');
    vi.stubEnv('NODEMAILER_PASSWORD', 'secret');

    const service = new NodemailerEmailService();
    sendMailMock.mockResolvedValue(undefined);

    await service.sendEmail({ to: 't@t.t', subject: 'One', html: '<p>1</p>' });

    // Change env AFTER construction
    vi.stubEnv('NODEMAILER_EMAIL', 'second@example.com');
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
    vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
    vi.stubEnv('NODEMAILER_EMAIL', 'from@example.com');
    vi.stubEnv('NODEMAILER_PASSWORD', 'secret');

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
    vi.stubEnv('NODEMAILER_SERVICE', 'ses');
    vi.stubEnv('NODEMAILER_EMAIL', 'aws@example.com');
    vi.stubEnv('NODEMAILER_PASSWORD', 'aws-secret');

    new NodemailerEmailService();
    expect(createTransportSpy).toHaveBeenCalledWith({
      service: 'ses',
      auth: { user: 'aws@example.com', pass: 'aws-secret' },
    });
  });
});
