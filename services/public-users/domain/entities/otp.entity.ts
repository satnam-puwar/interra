import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface OtpAttributes {
  email: string;
  otpCode: string;
  expiresAt: Date;
  isUsed: boolean;
}

export class Otp extends Entity<OtpAttributes> {
  markAsUsed(): void {
    if (this.attributes.isUsed) {
      throw new Error('OTP has already been used');
    }

    if (this.isExpired()) {
      throw new Error('Cannot use expired OTP');
    }

    this.attributes.isUsed = true;
  }

  isExpired(): boolean {
    return new Date() > this.attributes.expiresAt;
  }

  isValid(): boolean {
    return !this.attributes.isUsed && !this.isExpired();
  }

  // Static factory method for creating new OTP
  static create(
    attributes: {
      email: string;
      otpCode: string;
      expiresAt: Date;
    },
    createdBy: UUID
  ): Otp {
    // Domain validation logic
    if (!attributes.email.includes('@')) {
      throw new Error('Invalid email format');
    }

    if (attributes.email.trim().length === 0) {
      throw new Error('Email cannot be empty');
    }

    if (attributes.otpCode.trim().length === 0) {
      throw new Error('OTP code cannot be empty');
    }

    if (attributes.otpCode.length < 4) {
      throw new Error('OTP code must be at least 4 characters');
    }

    if (attributes.expiresAt <= new Date()) {
      throw new Error('OTP expiration date must be in the future');
    }

    return new Otp(
      {
        email: attributes.email.toLowerCase().trim(),
        otpCode: attributes.otpCode.trim(),
        expiresAt: attributes.expiresAt,
        isUsed: false,
      },
      {
        createdBy,
        updatedBy: createdBy, // Set updatedBy to createdBy for new entities
        // id, createdAt, updatedAt will be auto-generated
      }
    );
  }
}
