import * as dotenv from 'dotenv';
import path from 'path';
import jwt from 'jsonwebtoken';
import type { AppTokenPayloadDTO } from '@intterra/http';

// Load environment variables from the .env file
dotenv.config({ path: path.resolve(__dirname, './../../.env') });

const user1Id = 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d';
const tenant1Id = '67498291-cd19-4d59-a9a9-826c467812de';

const validJwtPayload: AppTokenPayloadDTO = {
  userId: user1Id,
  tenantId: tenant1Id,
  email: 'fake@example.com',
  sessionId: 'session',
  externalAuthUserId: 'external',
  iat: Math.floor(Date.now() / 1000),
  roles: ['user'],
};

export function buildJwt(): string | null {
  const secret = process.env['JWT-SECRET'] ?? '';

  if (secret === '') {
    console.error('JWT-SECRET environment variable is not set.');
    return null;
  } else {
    const token = jwt.sign(validJwtPayload, secret);
    console.log('Generated JWT:', token);
    return token;
  }
}

buildJwt();
