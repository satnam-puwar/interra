import type { IntterraAdminUser, IntterraAdminUserAttributes } from '../entities';

// UserRepository: Interface defining methods for interacting with the user data repository.
export interface IntterraAdminRepository {

    add(user: Omit<IntterraAdminUserAttributes, 'active'>): Promise<IntterraAdminUser>;


    getByEmail(email: string): Promise<IntterraAdminUser | null>;


    getByFusionAuthUserId(fusionAuthUserId: string): Promise<IntterraAdminUser | null>;


    updateByFusionAuthUserId(fusionAuthUserId: string,
        user: Partial<IntterraAdminUserAttributes>): Promise<IntterraAdminUser>;
}