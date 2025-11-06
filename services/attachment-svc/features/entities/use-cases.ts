// ---- Import your use case factories (each returns a KeyedUseCase when given deps)
import type { Ctx as CommonContext } from '@intterra/shared-domain/mediator';
import {
  makeGetEntityAttachments,
  type Deps as GetEntityAttachmentsDeps,
} from './get-entity-attachments/get-entity-attachments.use-case';

// ---- Service-level Context & Deps -------------------------------------------
export type Ctx = CommonContext;
export type Deps = GetEntityAttachmentsDeps;

// ---- Tuple builder so literal keys are preserved -----------------------------
export type BuiltUseCases = readonly [ReturnType<typeof makeGetEntityAttachments>];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeGetEntityAttachments(deps)] as const;
}

// ---- Types for mediator generics --------------------------------------------
export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

/**
 * Map each use case key to its corresponding use case.
 */
export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

// ---- Runtime array to inject into the Mediator ------------------------------
export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
