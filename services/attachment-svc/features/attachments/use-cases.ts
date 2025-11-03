// ---- Import your use case factories (each returns a KeyedUseCase when given deps)
import type { Ctx as CommonContext } from '@intterra/shared-domain/mediator';
import {
  makeCreateAttachment,
  type Deps as CreateAttachmentDeps,
} from './create-attachment/create-attachment.use-case';
import {
  makeDeleteAttachment,
  type Deps as DeleteAttachmentDeps,
} from './delete-attachment/delete-attachment.use-case';
import {
  makeGetAttachment,
  type Deps as GetAttachmentDeps,
} from './get-attachment/get-attachment.use-case';
import {
  makeSearchAttachments,
  type Deps as SearchAttachmentsDeps,
} from './search-attachments/search-attachments.use-case';

// ---- Service-level Context & Deps -------------------------------------------
export type Ctx = CommonContext;
export type Deps = CreateAttachmentDeps &
  DeleteAttachmentDeps &
  GetAttachmentDeps &
  SearchAttachmentsDeps;

// ---- Tuple builder so literal keys are preserved -----------------------------
export type BuiltUseCases = readonly [
  ReturnType<typeof makeCreateAttachment>,
  ReturnType<typeof makeDeleteAttachment>,
  ReturnType<typeof makeGetAttachment>,
  ReturnType<typeof makeSearchAttachments>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [
    makeCreateAttachment(deps),
    makeDeleteAttachment(deps),
    makeGetAttachment(deps),
    makeSearchAttachments(deps),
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
