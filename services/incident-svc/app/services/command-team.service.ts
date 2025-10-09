import type {
  CommandTeamListResponse,
  ICommandTeamRepository,
  ICommandTeamService,
} from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from 'service-name';

export class CommandTeamService implements ICommandTeamService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly commandTeamRepo: ICommandTeamRepository,
  ) {}

  async getCommandTeams(tenantId: UUID, principal: Principal): Promise<CommandTeamListResponse> {
    await this.authz.enforceOrThrow(principal, 'command-team:read', {
      kind: 'command-team',
      tenant: tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/command-team`,
    });

    const commandTeams = await this.commandTeamRepo.getByTenantId(tenantId);

    return {
      commandTeams: commandTeams.map(commandTeam => ({
        id: commandTeam.id,
        name: commandTeam.attributes.name,
        description: commandTeam.attributes.description ?? null,
      })),
    };
  }
}
