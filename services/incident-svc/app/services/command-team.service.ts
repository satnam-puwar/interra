import type {
  ICommandTeamRepository,
  CommandTeamListResponse,
  ICommandTeamService,
} from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

export class CommandTeamService implements ICommandTeamService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly commandTeamRepo: ICommandTeamRepository,
  ) {}

  async getCommandTeams(
    tenantId: string,
    principal: Principal,
  ): Promise<CommandTeamListResponse> {
    await this.authz.enforceOrThrow(principal, 'command-team:read', {
      kind: 'command-team',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId}/command-team`,
    });

    const commandTeams = await this.commandTeamRepo.getByTenantId(tenantId);

    return {
      commandTeams: commandTeams.map(commandTeam => ({
        id: commandTeam.id.attributes.value,
        name: commandTeam.attributes.name,
        description: commandTeam.attributes.description ?? null,
      })),
    };
  }
}
