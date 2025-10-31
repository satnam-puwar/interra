// ---- Import your use case factories (each returns a KeyedUseCase when given deps)
import {
  makeCreateAttachmentLink,
  type Ctx as CreateAttachmentLinkCtx,
  type Deps as CreateAttachmentLinkDeps,
} from './attachment-links/create-attachment-link/create-attachment-link.use-case';

// ---- Service-level Context & Deps -------------------------------------------
// If you add more factories with their own ctx/deps, intersect them here.
export type Ctx = CreateAttachmentLinkCtx;
export type Deps = CreateAttachmentLinkDeps;

// ---- Tuple builder so literal keys are preserved -----------------------------
type BuiltUseCases = readonly [
  ReturnType<typeof makeCreateAttachmentLink>,
  // Add more: ReturnType<typeof makeX>,
];

export function buildUseCases(deps: Deps): BuiltUseCases {
  return [
    makeCreateAttachmentLink(deps),
    // makeX(deps),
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
