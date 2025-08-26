// import { describe, it, expect, vi, beforeEach } from 'vitest';
// import plugin from './fastify-authz';
// import { ConfigurationError, UnauthorizedError, ForbiddenError } from '@intterra/errors';

// // lib/http/middleware/authz/fastify-authz.test.ts

// // const ConfigurationError = class extends Error {};
// // const ForbiddenError = class extends Error {};
// // const UnauthorizedError = class extends Error {};

// // vi.mock('@intterra/errors', () => ({
// //   ConfigurationError,
// //   ForbiddenError,
// //   UnauthorizedError,
// // }));

// const fakePrincipal = { authenticated: true };
// const fakePrincipalUnauth = { authenticated: false };

// const mapAppTokenPayloadToPrincipal = vi.fn(() => fakePrincipal);

// vi.mock('./map-app-token-payload-to-principal', () => ({
//   mapAppTokenPayloadToPrincipal,
// }));

// describe('fastify-authz plugin', () => {
//   let fastify: any;
//   let addHook: any;
//   let decorate: any;
//   let decorateRequest: any;
//   let hasRequestDecorator: any;
//   let authorizationService: any;

//   beforeEach(() => {
//     addHook = vi.fn();
//     decorate = vi.fn();
//     decorateRequest = vi.fn();
//     hasRequestDecorator = vi.fn(() => false);
//     authorizationService = { can: vi.fn() };
//     fastify = {
//       decorate,
//       decorateRequest,
//       hasRequestDecorator,
//       addHook,
//     };
//   });

//   it('throws ConfigurationError if authorizationService is missing', () => {
//     expect(() =>
//       // @ts-expect-error
//       plugin(fastify, {}, () => {}),
//     ).toThrow(ConfigurationError);
//   });

//   it('registers hook at correct lifecycle', () => {
//     plugin(fastify, { authorizationService }, () => {});
//     expect(addHook).toHaveBeenCalledWith('preHandler', expect.any(Function));
//   });

//   it('sets up authz and principal decorators', () => {
//     plugin(fastify, { authorizationService }, () => {});
//     expect(decorate).toHaveBeenCalledWith('authz', authorizationService);
//     expect(decorateRequest).toHaveBeenCalledWith('principal');
//   });

//   it('does not decorate request if already present', () => {
//     hasRequestDecorator.mockReturnValue(true);
//     plugin(fastify, { authorizationService }, () => {});
//     expect(decorateRequest).not.toHaveBeenCalled();
//   });

//   it('allows anonymous access if allowAnonymous is true', async () => {
//     plugin(fastify, { authorizationService }, () => {});
//     const hook = addHook.mock.calls[0][1];
//     const req: any = {
//       userPayload: {},
//       routeOptions: { config: { auth: { allowAnonymous: true } } },
//     };
//     await expect(hook(req)).resolves.toBeUndefined();
//   });

//   it('throws UnauthorizedError if principal is not authenticated', async () => {
//     mapAppTokenPayloadToPrincipal.mockReturnValueOnce(fakePrincipalUnauth);
//     plugin(fastify, { authorizationService }, () => {});
//     const hook = addHook.mock.calls[0][1];
//     const req: any = {
//       userPayload: {},
//       routeOptions: { config: { auth: { allowAnonymous: false } } },
//     };
//     await expect(hook(req)).rejects.toBeInstanceOf(UnauthorizedError);
//   });

//   it('throws ForbiddenError if requirements are not met', async () => {
//     authorizationService.can.mockResolvedValue(false);
//     plugin(fastify, { authorizationService }, () => {});
//     const hook = addHook.mock.calls[0][1];
//     const req: any = {
//       userPayload: {},
//       routeOptions: {
//         config: {
//           auth: {
//             requires: [{ action: 'read', resource: 'doc' }],
//             mode: 'all',
//             allowAnonymous: false,
//           },
//         },
//       },
//     };
//     await expect(hook(req)).rejects.toBeInstanceOf(ForbiddenError);
//   });

//   it('passes if requirements are met (mode: all)', async () => {
//     authorizationService.can.mockResolvedValue(true);
//     plugin(fastify, { authorizationService }, () => {});
//     const hook = addHook.mock.calls[0][1];
//     const req: any = {
//       userPayload: {},
//       routeOptions: {
//         config: {
//           auth: {
//             requires: [{ action: 'read', resource: 'doc' }],
//             mode: 'all',
//             allowAnonymous: false,
//           },
//         },
//       },
//     };
//     await expect(hook(req)).resolves.toBeUndefined();
//   });

//   it('passes if any requirement is met (mode: any)', async () => {
//     authorizationService.can.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
//     plugin(fastify, { authorizationService }, () => {});
//     const hook = addHook.mock.calls[0][1];
//     const req: any = {
//       userPayload: {},
//       routeOptions: {
//         config: {
//           auth: {
//             requires: [
//               { action: 'read', resource: 'doc1' },
//               { action: 'read', resource: 'doc2' },
//             ],
//             mode: 'any',
//             allowAnonymous: false,
//           },
//         },
//       },
//     };
//     await expect(hook(req)).resolves.toBeUndefined();
//   });

//   it('supports async resource functions', async () => {
//     authorizationService.can.mockResolvedValue(true);
//     const asyncResource = vi.fn().mockResolvedValue('asyncDoc');
//     plugin(fastify, { authorizationService }, () => {});
//     const hook = addHook.mock.calls[0][1];
//     const req: any = {
//       userPayload: {},
//       routeOptions: {
//         config: {
//           auth: {
//             requires: [{ action: 'read', resource: asyncResource }],
//             mode: 'all',
//             allowAnonymous: false,
//           },
//         },
//       },
//     };
//     await expect(hook(req)).resolves.toBeUndefined();
//     expect(asyncResource).toHaveBeenCalledWith(req);
//   });

//   it('skips check if no config', async () => {
//     plugin(fastify, { authorizationService }, () => {});
//     const hook = addHook.mock.calls[0][1];
//     const req: any = { userPayload: {}, routeOptions: {} };
//     await expect(hook(req)).resolves.toBeUndefined();
//   });
// });
