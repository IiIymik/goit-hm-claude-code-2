# mediateka-api

A REST backend for a personal media list (books, movies, series, games). A frontend will use it later. The stack is Express 5, Prisma 7 on SQLite, Zod 4 and Node 24 (ESM). TypeScript runs directly in Node, with no build step.

## Checks

Run these after every change. All three pass on a clean checkout:

- `npm run lint`
- `npm run typecheck`
- `npm run format:check`. To fix formatting, run `npm run format`; it rewrites files.

To run the server: `npm run dev` (port from `PORT` in `.env`, default 3000). Demo login: `demo@example.com` / `password123`. API docs: Swagger UI at `/docs`, raw description at `/docs/openapi.yaml`.

## Reuse before writing new code

Request flow: router → `validate` → controller → service → Prisma. New features follow the same layout: `src/<feature>/<feature>.{router,controller,service,schema}.ts`.

- **Validation**: `validate({ body, query, params })` from `src/middleware/validate.ts`. It writes the parsed body to `req.body`, and query and params to `res.locals.query` and `res.locals.params`. Read query and params from `res.locals`; `req.query` stays unparsed.
- **Current user**: put `authenticate` on the route, then call `getAuthUser(res)` (`src/middleware/authenticate.ts`).
- **Session cookie**: `readSessionToken`, `setSessionCookie`, `clearSessionCookie` (`src/middleware/authenticate.ts`), and `hashToken` (`src/helpers/hash-token.ts`). Store only the hash of a token in the database.
- **Errors**: throw `createError(status, message)` from `http-errors`. `src/middleware/error-handler.ts` turns it into `{ message }`, and a `ZodError` into a 400 `{ message, errors: { field: [msgs] } }`. For a business-rule violation that should look like a validation error, throw a `ZodError` with a `path`, as `src/media/completion-rule.ts` does.
- **Media status, rating and completedAt**: compute them with `applyCompletionRule` (`src/media/completion-rule.ts`), on create and on update.
- **Media response shape**: `mediaSelect` in `src/media/media.service.ts` (it excludes `userId`).
- **Schemas**: extend the existing ones.
  - `src/auth/auth.schema.ts`: `registerSchema`, `loginSchema`.
  - `src/media/media.schema.ts`: `createMediaSchema`, `updateMediaSchema`, `listMediaQuerySchema`, `mediaIdParamsSchema`, `ratingSchema`, `mediaTypeSchema`, `mediaStatusSchema`.
  - Build enums from Prisma's (`generated/prisma/enums.ts`).
  - Body schemas are `z.strictObject`, so unknown fields give 400.
- **Config**: read env through `env` (`src/config/env.ts`); add new variables to its schema and to `.env.example`.

## Pitfalls

- **Imports**: relative imports end in `.ts` (`tsconfig.json` sets `rewriteRelativeImportExtensions`). Use only erasable TypeScript syntax: no `enum`, no `namespace`, no parameter properties.
- **Generated client**: `generated/prisma` is generated and gitignored. After editing `prisma/schema.prisma`, run `npx prisma generate`. Then create a migration, which needs the user's approval because it changes the database.
- **Ownership**: scope every media query by both id and owner, `where: { id, userId }`. Another user's item returns 404, never 403, so a client cannot learn that the item exists.
- **Async errors**: Express 5 forwards errors thrown in async handlers. Throw; `try/catch` + `next(err)` is unnecessary.
- **Databases**:
  - `npm run db:reset` wipes `dev.db` and reseeds it.
  - `npm test` deletes `test.db` and runs `prisma migrate deploy` against it (`vitest.global-setup.ts`).
  - Router tests clear all users in `beforeEach`.
- **Seed data**: the seed contains the same title under different types ("The Witcher", "Dune"). Keep it in step with any uniqueness rule.

## API description

`docs/openapi.yaml` describes every endpoint under `/auth` and `/media`; see `specs/api-docs.md`.

- **A change to an endpoint updates `docs/openapi.yaml` in the same commit**: routes, fields, limits, status codes, rules and examples.
- A new API router goes into `apiRouters` in `src/app.ts`. `src/docs/openapi.test.ts` fails when the routes and the description differ, or the description is invalid. It does not check fields or responses, so keep those in step by hand.
- A `PRD.md` rule marked **[change]** that the server does not follow yet is labelled where it applies: the `description` starts with `**Not implemented yet.**` and the element has `x-not-implemented: true`. The change that implements the rule removes both and describes the new behaviour.

## Docs

- `PRD.md`: product purpose, features, business rules and open questions. Read it before changing behaviour, validation or anything a client sees, and when a rule in the code looks wrong.
- `specs/`: one spec per feature, with its goal, done-when behaviour, edge cases and scope. Read the feature's spec before working on that feature or changing its behaviour.
- `ROADMAP.md`: planned tasks in priority order. Read it when choosing the next task or when a change touches a planned feature.
