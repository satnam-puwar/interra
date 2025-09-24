import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NodemailerEmailService } from './nodemailer-email';
// Mock nodemailer module to avoid requiring real dependency resolution
vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(),
  },
}));
import nodemailer from 'nodemailer';

let sendMailMock: ReturnType<typeof vi.fn>;
let createTransportSpy: any;

// Preserve original env
const originalEnv = { ...process.env };

beforeEach(() => {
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
  it('should throw if required configuration parameters are missing', () => {
    expect(() => new NodemailerEmailService('', '', '')).toThrow(
      'Nodemailer configuration parameters are required.',
    );
  });

  it('should throw when service is set but email missing', () => {
    expect(() => new NodemailerEmailService('gmail', '', 'secret')).toThrow(
      'Nodemailer configuration parameters are required.',
    );
  });

  it('should throw when email is set but service missing', () => {
    expect(() => new NodemailerEmailService('', 'user@example.com', 'secret')).toThrow(
      'Nodemailer configuration parameters are required.',
    );
  });

  it('should throw when password is missing', () => {
    expect(() => new NodemailerEmailService('gmail', 'user@example.com', '')).toThrow(
      'Nodemailer configuration parameters are required.',
    );
  });

  it('should throw when any parameter is empty string', () => {
    expect(() => new NodemailerEmailService('', 'user@example.com', 'secret')).toThrow(
      'Nodemailer configuration parameters are required.',
    );

    expect(() => new NodemailerEmailService('gmail', '', 'secret')).toThrow(
      'Nodemailer configuration parameters are required.',
    );

    expect(() => new NodemailerEmailService('gmail', 'user@example.com', '')).toThrow(
      'Nodemailer configuration parameters are required.',
    );
  });

  it('should create a transporter with provided parameters', () => {
    new NodemailerEmailService('gmail', 'test@example.com', 'secret');

    expect(createTransportSpy).toHaveBeenCalledTimes(1);
    expect(createTransportSpy).toHaveBeenCalledWith({
      service: 'gmail',
      auth: { user: 'test@example.com', pass: 'secret' },
    });
  });

  it('should send an email with correct mail options', async () => {
    const service = new NodemailerEmailService('gmail', 'from@example.com', 'secret');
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
    const service = new NodemailerEmailService('gmail', 'from@example.com', 'secret');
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
    const service = new NodemailerEmailService('gmail', 'from@example.com', 'secret');
    sendMailMock.mockResolvedValue(undefined);

    await service.sendEmail({ to: 'a@b.c', subject: '1', html: '<p>1</p>' });
    await service.sendEmail({ to: 'd@e.f', subject: '2', html: '<p>2</p>' });

    expect(createTransportSpy).toHaveBeenCalledTimes(1);
    expect(sendMailMock).toHaveBeenCalledTimes(2);
  });

  it('should use consistent from email across multiple sends', async () => {
    const service = new NodemailerEmailService('gmail', 'first@example.com', 'secret');
    sendMailMock.mockResolvedValue(undefined);

    await service.sendEmail({ to: 't@t.t', subject: 'One', html: '<p>1</p>' });
    await service.sendEmail({ to: 't@t.t', subject: 'Two', html: '<p>2</p>' });

    expect(sendMailMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ from: 'first@example.com' }),
    );
    expect(sendMailMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ from: 'first@example.com' }),
    );
  });

  it('should wrap errors thrown by transporter.sendMail', async () => {
    const service = new NodemailerEmailService('gmail', 'from@example.com', 'secret');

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
    new NodemailerEmailService('ses', 'aws@example.com', 'aws-secret');
    expect(createTransportSpy).toHaveBeenCalledWith({
      service: 'ses',
      auth: { user: 'aws@example.com', pass: 'aws-secret' },
    });
  });
});
