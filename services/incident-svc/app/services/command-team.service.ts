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

  async getCommandTeams(principal: Principal): Promise<CommandTeamListResponse> {
    const tenantId = principal.tenantId.attributes.value;

    await this.authz.enforceOrThrow(principal, 'command-team:read', {
      kind: 'command-team',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId}/command-team`,
    });

    const commandTeams = await this.commandTeamRepo.getByTenantId(principal.tenantId);

    return {
      commandTeams: commandTeams.map(commandTeam => ({
        id: commandTeam.id,
        name: commandTeam.attributes.name,
        description: commandTeam.attributes.description ?? null,
      })),
    };
  }
}
