export interface IUseCase<TRequest, TResponse = void> {
  execute(request: TRequest): Promise<TResponse>;
}
