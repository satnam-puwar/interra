import { ForbiddenError } from "@intterra/errors";
import type {
  IAuthorizationService,
  Subject,
  Resource,
} from "./authorization-service.types";
import type { Enforcer } from "casbin";

export class CasbinAuthorizationService implements IAuthorizationService {
  constructor(private readonly enforcer: Enforcer) {}

  async can(sub: Subject, act: string, obj: Resource): Promise<boolean> {
    return this.enforcer.enforce(
      sub.id,
      sub.dom,
      obj.kind,
      act
    ) as Promise<boolean>;
  }

  async enforceOrThrow(
    sub: Subject,
    act: string,
    obj: Resource
  ): Promise<void> {
    const ok = await this.can(sub, act, obj);
    if (!ok) {
      throw new ForbiddenError(
        `You are not authorized to perform this action ${act} on ${obj.kind}.`
      );
    }
  }
}
