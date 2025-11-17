import type { CreatePIIAccessLogRequest, PIIAccessLog } from '@domain/entities/pii-access-log.entity';
import type { IPIIHandler } from '@domain/interfaces';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';

export const key = 'pii-access.log' as const;

export type Request = {
  eventLogId: UUID;
  accessType: PIIAccessLog['accessType'];
  piiFields: string[];
  accessReason: string;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
  sessionId?: string | undefined;
  correlationId?: string | undefined;
};

export type Response = {
  accessLog: PIIAccessLog;
};

export type Deps = {
  piiHandler: IPIIHandler;
};

export class LogPIIAccess implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { piiHandler } = this.deps;
    const { resolvedTenantId } = ctx;

    // Prepare enriched request
    const enrichedRequest: CreatePIIAccessLogRequest = {
      eventLogId: request.eventLogId,
      accessType: request.accessType,
      piiFields: request.piiFields,
      principalId: ctx.principal.userId,
      tenantId: resolvedTenantId,
      sessionId: request.sessionId,
      ipAddress: request.ipAddress,
      userAgent: request.userAgent,
      accessReason: request.accessReason,
      correlationId: request.correlationId,
    };

    // Create access log
    const accessLog = await piiHandler.logAccess(enrichedRequest);

    return { accessLog };
  };
}

export const makeLogPIIAccess = (deps: Deps): LogPIIAccess => new LogPIIAccess(deps);
