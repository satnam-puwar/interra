// ---- Import your use case factories (each returns a KeyedUseCase when given deps)
import type { Ctx as CommonContext } from '@intterra/shared-domain/mediator';
import {
  makeCreateAttachmentLink,
  type Deps as CreateAttachmentLinkDeps,
} from './create-attachment-link/create-attachment-link.use-case';

import {
  makeDeleteAttachmentLink,
  type Deps as DeleteAttachmentLinkDeps,
} from './delete-attachment-link/delete-attachment-link.use-case';

import {
  makeGetAttachmentLinks,
  type Deps as GetAttachmentLinksDeps,
} from './get-attachment-link/get-attachment-link.use-case';

// ---- Service-level Context & Deps -------------------------------------------
// If you add more factories with their own ctx/deps, intersect them here.
export type Ctx = CommonContext;
export type Deps = CreateAttachmentLinkDeps & DeleteAttachmentLinkDeps & GetAttachmentLinksDeps;

// ---- Tuple builder so literal keys are preserved -----------------------------
export type BuiltUseCases = readonly [
  ReturnType<typeof makeCreateAttachmentLink>,
  ReturnType<typeof makeDeleteAttachmentLink>,
  ReturnType<typeof makeGetAttachmentLinks>,
];

export function buildUseCases(deps: Deps): BuiltUseCases {
  return [
    makeCreateAttachmentLink(deps),
    makeDeleteAttachmentLink(deps),
    makeGetAttachmentLinks(deps),
  ] as const;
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
