import type { IntterraUserRepository } from '@domain/interfaces/intterra-user-repo';
import { IntterraUser } from '@domain/entities/intterra-user';
import type {
  CreateUserPayload,
  UpdateUserPayload,
  IIntterraUserService,
} from '@domain/interfaces/intterra-user-service';
import { CommonError } from '@intterra/errors'; // define this error in your error module

export class IntterraUserAppService implements IIntterraUserService {
  constructor(private readonly userRepository: IntterraUserRepository) {}

  async createUser(payload: CreateUserPayload): Promise<IntterraUser> {
    // Check if user with same email exists (or add more checks if needed)
    const existing = await this.userRepository.getByEmail(payload.email);
    if (existing) {
      throw new CommonError(
        `User with email '${payload.email}' already exists.`,
        409
      );
    }

    const savedUser = await this.userRepository.add({
      fusionAuthUserId: payload.fusionAuthUserId,
      primaryTenantId: payload.primaryTenantId,
      email: payload.email,
      firstName: payload.firstName,
      lastName: payload.lastName,
      userType: 'TENANT_ADMIN',
      isGuest: false,
      guestExpiry: null,
      title: payload.title ?? null,
      agency: payload.agency ?? null,
      primaryPhone: payload.primaryPhone ?? null,
      secondaryPhone: payload.secondaryPhone ?? null,
      skills: payload.skills ?? null,
      communicationPreferences: payload.communicationPreferences ?? {
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: true,
      }
    });

    return new IntterraUser(savedUser.attributes);
  }

  async getUserById(userId: string): Promise<IntterraUser | null> {
    return this.userRepository.getById(userId);
  }

  async getUserByEmail(email: string): Promise<IntterraUser | null> {
    return this.userRepository.getByEmail(email);
  }

  async updateUserById(userId: string, updates: UpdateUserPayload): Promise<IntterraUser> {
    return this.userRepository.updateByUserId(userId, updates);
  }

  async activateUser(userId: string): Promise<IntterraUser> {
    const user = await this.userRepository.getById(userId);
    if (!user) throw new Error('User not found');

    user.activate?.(); // assuming you add activate/deactivate methods in entity if needed
    return this.userRepository.updateByUserId(userId, { active: true });
  }

  async deactivateUser(userId: string): Promise<IntterraUser> {
    const user = await this.userRepository.getById(userId);
    if (!user) throw new Error('User not found');

    user.deactivate?.();
    return this.userRepository.updateByUserId(userId, { active: false });
  }
}
