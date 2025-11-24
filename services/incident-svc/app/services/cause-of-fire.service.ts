import type { CauseOfFire } from '@domain/entities';
import type { ICauseOfFireRepository, ICauseOfFireService } from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from 'service-name';

export class CauseOfFireService implements ICauseOfFireService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly causeOfFireRepo: ICauseOfFireRepository,
  ) {}

  async getCauseOfFires(tenantId: UUID, principal: Principal): Promise<CauseOfFire[]> {
    await this.authz.enforceOrThrow(principal, 'cause-of-fire:read', {
      kind: 'cause-of-fire',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/cause-of-fire`,
    });

    const causeOfFires = await this.causeOfFireRepo.getByTenantId(tenantId);

    return causeOfFires;
  }
}
