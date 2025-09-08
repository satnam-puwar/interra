import type {
  IInvitationService,
  CreateInvitationLinkPayload,
  InvitationLinkResponse,
} from '@domain/interfaces/invitation-service';
import type { IInvitationRepository } from '@domain/interfaces/invitation-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, ConfigurationError } from '@intterra/errors';
import { randomBytes } from 'crypto';

export class InvitationService implements IInvitationService {
  private readonly baseUrl: string;

  constructor(
    private readonly invitationRepo: IInvitationRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly groupRepo: IGroupRepository,
  ) {
    const baseUrl = process.env['INVITATION-BASE-URL'];
    if (baseUrl === undefined || baseUrl === null || baseUrl === '') {
      throw new ConfigurationError('INVITATION-BASE-URL environment variable is required');
    }
    this.baseUrl = baseUrl;
  }

  async createInvitationLink(
    payload: CreateInvitationLinkPayload,
  ): Promise<InvitationLinkResponse> {
    // Validate role IDs if provided
    if (payload.roleIds && payload.roleIds.length > 0) {
      const rolePromises = payload.roleIds.map(async roleId => this.roleRepo.getById(roleId));
      const roleResults = await Promise.all(rolePromises);

      const missingRoleIds: string[] = [];
      roleResults.forEach((role, index) => {
        if (!role) {
          missingRoleIds.push(payload.roleIds![index].attributes.value);
        }
      });

      if (missingRoleIds.length > 0) {
        throw new NotFoundError(`Roles not found: ${missingRoleIds.join(', ')}`);
      }
    }

    // Validate group IDs if provided
    if (payload.groupIds && payload.groupIds.length > 0) {
      const groupPromises = payload.groupIds.map(async groupId => this.groupRepo.getById(groupId));
      const groupResults = await Promise.all(groupPromises);

      const missingGroupIds: string[] = [];
      groupResults.forEach((group, index) => {
        if (!group) {
          missingGroupIds.push(payload.groupIds![index].attributes.value);
        }
      });

      if (missingGroupIds.length > 0) {
        throw new NotFoundError(`Groups not found: ${missingGroupIds.join(', ')}`);
      }
    }

    // Generate a unique token
    const token = randomBytes(32).toString('hex');

    // Create the invitation
    const invitation = await this.invitationRepo.createInvitation({
      tenantId: new UUID(payload.tenantId),
      purpose: payload.purpose,
      token,
      targetAudience: payload.targetAudience,
      expiresAt: new Date(payload.expiresAt),
      createdBy: new UUID(payload.createdBy),
      updatedBy: new UUID(payload.updatedBy),
      roleIds: payload.roleIds,
      groupIds: payload.groupIds,
    });

    // Generate the invitation URL
    const invitationUrl = `${this.baseUrl}/invite/${token}`;

    return {
      invitationData: invitation,
      invitationUrl,
    };
  }
}
