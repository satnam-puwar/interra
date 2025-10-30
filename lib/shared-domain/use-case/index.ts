import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '../../authz';

export interface IUseCase<TRequest, TResponse = void> {
  execute(request: TRequest): Promise<TResponse>;
}

export interface IdentityContext {
  principal: Principal;
}

export interface TenantContext {
  tenantId: UUID;
}

export type UseCaseContext = IdentityContext & TenantContext;

export interface AnonymousUseCaseRequest<TData> {
  data: TData;
}

export interface UseCaseRequest<TData, TContext = UseCaseContext>
  extends AnonymousUseCaseRequest<TData> {
  context: TContext;
}
