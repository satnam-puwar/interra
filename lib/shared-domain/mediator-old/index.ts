import { UUID } from '../value-objects';
import { Mediator } from './mediator';
import { createPinoLoggingContext, type Ctx, type UseCase } from './mediator.types';
import { logging, slowRequestLogger } from './middleware/logging';

// Example use case
type CreateThingRequest = { tenantId: UUID; name: string };
type CreateThingResponse = { id: string };

const createThing: UseCase<Ctx, CreateThingRequest, CreateThingResponse> = {
  key: 'CreateThing',
  async handle(ctx, req) {
    const { principal, logger } = ctx;
    const { name, tenantId } = req;

    logger.info('Creating thing for user', {
      userId: principal.userId.attributes.value,
      tenantId: tenantId.attributes.value,
      name,
    });
    // Simulate async operation, e.g. database insert
    await new Promise(resolve => setTimeout(resolve, 200));

    logger.info('Thing created for user', {
      userId: principal.userId.attributes.value,
      tenantId: tenantId.attributes.value,
      name,
    });

    // Return result (in real code, this would likely be the result of a database insert or similar)
    return { id: `thing-${Math.random().toString(36).substr(2, 9)}` };
  },
};

export function createMediator(): Mediator<Ctx> {
  const mediator = new Mediator<Ctx>()
    .use(logging)
    .use(slowRequestLogger({ slowRequestThresholdMs: 100 }))
    // TODO
    // .use(validation)
    // .use(caching)
    // , etc.
    .register(createThing);
  return mediator;
}

export async function executeTestCreateThing(): Promise<CreateThingResponse> {
  const mediator = createMediator();
  const ctx: Ctx = {
    principal: {
      userId: new UUID('123e4567-e89b-12d3-a456-426614174000'),
      tenantId: new UUID('123e4567-e89b-12d3-a456-426614174001'),
      authenticated: true,
    },

    logger: createPinoLoggingContext().logger,
  };
  const req: CreateThingRequest = {
    name: 'example',
    // cross tenant access
    tenantId: new UUID('67498291-cd19-4d59-a9a9-826c467812de'),
  };
  return mediator.execute<CreateThingRequest, CreateThingResponse>('CreateThing', ctx, req);
}
