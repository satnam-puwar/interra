export interface UserDTO {
  id: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PatchUserDTO {
  email?: string;
}

export interface UpdateUserDTO {
  email: string;
}