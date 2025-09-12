import type { UserMfa } from '@domain/entities';

export interface CreateUserMfaRequestDTO {
  userId: string;
  mfaType: string;
  mfaValue?: string | null;
  isEnabled?: boolean;
}

export interface UpdateUserMfaRequestDTO {
  mfaValue?: string | null;
  isEnabled?: boolean;
}

export interface UserMfaDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    userId: string;
    mfaType: string;
    mfaValue: string | null;
    isEnabled: boolean;
  };
}

export function transformUserMfaToDTO(mfa: UserMfa): UserMfaDTO {
  return {
    id: mfa.id.attributes.value,
    createdAt: mfa.createdAt.toISOString(),
    updatedAt: mfa.updatedAt.toISOString(),
    createdBy: mfa.createdBy.attributes.value,
    updatedBy: mfa.updatedBy.attributes.value,
    attributes: {
      userId: mfa.attributes.userId.attributes.value,
      mfaType: mfa.attributes.mfaType,
      mfaValue: mfa.attributes.mfaValue ?? null,
      isEnabled: mfa.attributes.isEnabled ?? false,
    },
  };
}
