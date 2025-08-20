import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import nodemailer from 'nodemailer';
import { EmailService } from './email'; // adjust import path if needed
import type { SendEmailPayload } from '@domain/interfaces';

vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(),
  },
}));

describe('EmailService', () => {
  const sendMailMock = vi.fn();

  const envBackup = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...envBackup };
    process.env.NODEMAILER_SERVICE = 'gmail';
    process.env.NODEMAILER_EMAIL = 'test@example.com';
    process.env.NODEMAILER_PASSWORD = 'password123';

    (nodemailer.createTransport as unknown as Mock).mockReturnValue({
      sendMail: sendMailMock,
    });
  });

  afterEach(() => {
    process.env = envBackup;
  });

  it('should throw error if required env vars are missing', () => {
    delete process.env.NODEMAILER_SERVICE;
    expect(() => new EmailService()).toThrowError(
      'Nodemailer environment variables are not set.'
    );
  });

  it('should create transporter with correct config', () => {
    new EmailService();
    expect(nodemailer.createTransport).toHaveBeenCalledWith({
      service: 'gmail',
      auth: {
        user: 'test@example.com',
        pass: 'password123',
      },
    });
  });

  it('should send email with correct options', async () => {
    const service = new EmailService();

    const payload: SendEmailPayload = {
      to: 'recipient@example.com',
      subject: 'Test Subject',
      templateName: 'staff-registered',
    };

    sendMailMock.mockResolvedValueOnce(undefined);

    await service.sendEmail(payload);

    expect(sendMailMock).toHaveBeenCalledWith({
      from: 'test@example.com',
      to: 'recipient@example.com',
      subject: 'Test Subject',
      html: expect.stringContaining('<!DOCTYPE html>'),
    });
  });

  it('should throw error if sending email fails', async () => {
    const service = new EmailService();
    sendMailMock.mockRejectedValueOnce(new Error('SMTP error'));

    const payload: SendEmailPayload = {
      to: 'recipient@example.com',
      subject: 'Test',
      templateName: 'staff-registered',
    };

    await expect(service.sendEmail(payload)).rejects.toThrowError(
      'Failed to send email.'
    );
  });

  it('should return HTML for "staff-registered" template', async () => {
    const service = new EmailService();
    const result = await service.getTemplateString('staff-registered');
    expect(result).toContain('<!DOCTYPE html>');
    expect(result).toContain('Registration Successful');
  });

  it('should return empty string for unknown template', async () => {
    const service = new EmailService();
    const result = await service.getTemplateString('unknown-template');
    expect(result).toBe('');
  });
});
