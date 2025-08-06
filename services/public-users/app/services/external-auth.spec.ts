import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExternalAuthService } from './external-auth';
import { ValidationError } from '@intterra/errors';

const mockUserRepo = {
  getByEmail: vi.fn(),
  add: vi.fn(),
  updateById: vi.fn()
};

const mockGoogleAuthService = {
  verifyToken: vi.fn()
};

const mockFirebaseAuthService = {
  verifyFirebaseToken: vi.fn()
};

const mockUser = {
  id: 'user-id',
  email: 'test@example.com',
  updateLastLogin: vi.fn(),
  attributes: { lastLoginAt: new Date() }
};

vi.mock('jsonwebtoken', () => ({
  default: {
    sign: vi.fn(() => 'mock-token')
  }
}));

process.env.JWT_SECRET = 'mock-secret';

describe('ExternalAuthService', () => {
  let service: ExternalAuthService;

  beforeEach(() => {
    service = new ExternalAuthService(
      mockUserRepo as any,
      mockGoogleAuthService as any,
      mockFirebaseAuthService as any
    );
    vi.clearAllMocks();
  });

  it('should throw ValidationError for unsupported providers', async () => {
    await expect(service.processExternalSignup({ provider: 'linkedin', providerToken: '', providerUserData: { name: '' } }))
      .rejects.toThrow(ValidationError);
  });

  it('should process Google signup and create new user', async () => {
    mockGoogleAuthService.verifyToken.mockResolvedValue({
      email: 'test@example.com',
      firstName: 'John',
      lastName: 'Doe',
      providerId: 'google123',
      picture: 'pic.jpg'
    });
    mockUserRepo.getByEmail.mockResolvedValue(null);
    mockUserRepo.add.mockResolvedValue(mockUser);

    const result = await service.processExternalSignup({
      provider: 'google',
      providerToken: 'valid-token',
      providerUserData: { name: '' }
    });

    expect(mockGoogleAuthService.verifyToken).toHaveBeenCalled();
    expect(mockUserRepo.add).toHaveBeenCalled();
    expect(result.user).toEqual(mockUser);
    expect(result.accessToken).toBe('mock-token');
  });

  it('should process Apple signup and update existing user', async () => {
    mockFirebaseAuthService.verifyFirebaseToken.mockResolvedValue({
      email: 'test@example.com',
      firstName: 'Alice',
      lastName: 'Smith',
      uid: 'apple456',
      picture: null,
      provider: 'apple.com'
    });
    mockUserRepo.getByEmail.mockResolvedValue(mockUser);

    const result = await service.processExternalSignup({
      provider: 'apple',
      providerToken: 'firebase-token',
      providerUserData: { name: 'Alice Smith' }
    });

    expect(mockFirebaseAuthService.verifyFirebaseToken).toHaveBeenCalled();
    expect(mockUser.updateLastLogin).toHaveBeenCalled();
    expect(mockUserRepo.updateById).toHaveBeenCalledWith('user-id', { lastLoginAt: expect.any(Date) });
    expect(result.accessToken).toBe('mock-token');
  });

  it('should throw error when Apple provider mismatch occurs', async () => {
    mockFirebaseAuthService.verifyFirebaseToken.mockResolvedValue({
      provider: 'google.com'
    });

    await expect(service.processExternalSignup({
      provider: 'apple',
      providerToken: 'firebase-token',
      providerUserData: { name: 'Apple User' }
    })).rejects.toThrow(ValidationError);
  });

  it('should throw error if JWT_SECRET is missing', () => {
    delete process.env.JWT_SECRET;

    expect(() =>
      ExternalAuthService.generateLocalJWT(mockUser as any)
    ).toThrowError('JWT_SECRET environment variable is not set.');
  });
  it('should generate JWT with valid secret', () => {
    process.env.JWT_SECRET = 'secret-key';

    const token = ExternalAuthService.generateLocalJWT({ id: 'user123' });
    expect(typeof token).toBe('string');
  });
});
