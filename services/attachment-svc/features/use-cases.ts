// ---- Import your use case factories (each returns a KeyedUseCase when given deps)
import type { Ctx as CommonContext } from '@intterra/shared-domain/mediator';
import {
  makeCreateAttachmentLink,
  type Deps as CreateAttachmentLinkDeps,
} from './attachment-links/create-attachment-link/create-attachment-link.use-case';

import {
  makeDeleteAttachmentLink,
  type Deps as DeleteAttachmentLinkDeps,
} from './attachment-links/delete-attachment-link/delete-attachment-link.use-case';

import {
  makeGetAttachmentLinks,
  type Deps as GetAttachmentLinksDeps,
} from './attachment-links/get-attachment-link/get-attachment-link.use-case';

import {
  makeCreateAttachment,
  type Deps as CreateAttachmentDeps,
} from './attachments/create-attachment/create-attachment.use-case';

import {
  makeDeleteAttachment,
  type Deps as DeleteAttachmentDeps,
} from './attachments/delete-attachment/delete-attachment.use-case';

import {
  makeGetAttachment,
  type Deps as GetAttachmentDeps,
} from './attachments/get-attachment/get-attachment.use-case';

import {
  makeSearchAttachments,
  type Deps as SearchAttachmentDeps,
} from './attachments/search-attachments/search-attachments.use-case';

import {
  makeGetEntityAttachments,
  type Deps as GetEntityAttachmentsDeps,
} from './entities/get-entity-attachments/get-entity-attachments.use-case';

// ---- Service-level Context & Deps -------------------------------------------
// If you add more factories with their own ctx/deps, intersect them here.
export type Ctx = CommonContext;
export type Deps = CreateAttachmentLinkDeps &
  DeleteAttachmentLinkDeps &
  GetAttachmentLinksDeps &
  CreateAttachmentDeps &
  DeleteAttachmentDeps &
  GetAttachmentDeps &
  SearchAttachmentDeps &
  GetEntityAttachmentsDeps;

// ---- Tuple builder so literal keys are preserved -----------------------------
type BuiltUseCases = readonly [
  ReturnType<typeof makeCreateAttachmentLink>,
  ReturnType<typeof makeDeleteAttachmentLink>,
  ReturnType<typeof makeGetAttachmentLinks>,
  ReturnType<typeof makeCreateAttachment>,
  ReturnType<typeof makeDeleteAttachment>,
  ReturnType<typeof makeGetAttachment>,
  ReturnType<typeof makeSearchAttachments>,
  ReturnType<typeof makeGetEntityAttachments>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [
    makeCreateAttachmentLink(deps),
    makeDeleteAttachmentLink(deps),
    makeGetAttachmentLinks(deps),
    makeCreateAttachment(deps),
    makeDeleteAttachment(deps),
    makeGetAttachment(deps),
    makeSearchAttachments(deps),
    makeGetEntityAttachments(deps),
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
