// ---- Import your use case factories (each returns a KeyedUseCase when given deps)
import type { Ctx as CommonContext } from '@intterra/shared-domain/mediator';

import {
  runtimeUseCases as attachmentLinkRuntimeUseCases,
  type BuiltUseCases as AttachmentLinkBuiltUseCases,
  type Deps as AttachmentLinkDeps,
} from './attachment-links/use-cases';

import {
  runtimeUseCases as attachmentsRuntimeUseCases,
  type BuiltUseCases as AttachmentsBuiltUseCases,
  type Deps as AttachmentsDeps,
} from './attachments/use-cases';

import {
  runtimeUseCases as entitiesRuntimeUseCases,
  type BuiltUseCases as EntitiesBuiltUseCases,
  type Deps as EntitiesDeps,
} from './entities/use-cases';

import {
  runtimeUseCases as healthRuntimeUseCases,
  type BuiltUseCases as HealthBuiltUseCases,
  type Deps as HealthDeps,
} from './health/use-cases';

// ---- Service-level Context & Deps -------------------------------------------
// If you add more factories with their own ctx/deps, intersect them here.
export type Ctx = CommonContext;

export type Deps = AttachmentLinkDeps & AttachmentsDeps & EntitiesDeps & HealthDeps;

// ---- Types for mediator generics --------------------------------------------
export type AllUseCases =
  | AttachmentLinkBuiltUseCases[number]
  | AttachmentsBuiltUseCases[number]
  | EntitiesBuiltUseCases[number]
  | HealthBuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

/**
 * Map each use case key to its corresponding use case.
 */
export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

// ---- Runtime array to inject into the Mediator ------------------------------
export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return [
    ...attachmentLinkRuntimeUseCases(deps),
    ...attachmentsRuntimeUseCases(deps),
    ...entitiesRuntimeUseCases(deps),
    ...healthRuntimeUseCases(deps),
  ];
}
