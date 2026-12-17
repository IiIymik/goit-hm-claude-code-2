# Spec: API documentation

ROADMAP task: "API documentation". Sources: `PRD.md` and the user's answers of 2026-12-17.

## Goal

A frontend developer learns the whole HTTP contract of mediateka-api from one place, an OpenAPI description in `docs/openapi.yaml`, and tries it from a Swagger UI page served by the API itself. The description states the contract `PRD.md` defines; where the server does not follow it yet, the description says so. The description changes together with the endpoints it describes.

## Behaviour

**Contract source**

- Done when the description states the behaviour `PRD.md` defines for every documented endpoint, field and rule.
- Done when every rule `PRD.md` marks **[change]** that touches a documented endpoint carries the label "not implemented yet" at the place it applies (a parameter, a field limit, an error response or a rule text). The label leaves the description in the same change that makes the server follow the rule.

- Done when behaviour the server has and `PRD.md` does not state is described as the server behaves today: an update with an empty body, logout without a session, a malformed JSON body, an unknown route.
- Done when all descriptions and examples are in English.

**Coverage**

- Done when every endpoint the server exposes under `/auth` and `/media` is described, and the description names no endpoint the server lacks.
- Done when every request field and query parameter is described with its type, limits, default, allowed values and whether it is required, and the description states that a request with unknown fields gets 400.
- Done when each endpoint describes the status codes important to a client, each with its body shape:
  - success responses, with the media item shape `PRD.md` describes;
  - 400 validation errors in the shape `{ message, errors: { field: [messages] } }`;
  - 401 when there is no valid session, on every endpoint that needs one;
  - 404 for a media item that does not exist, worded as plain "not found";
  - 409 Conflict with `{ message }` when a create or rename produces a duplicate title and type (rule 8, "not implemented yet"). This status code is recorded here only, not in `PRD.md`.
- Done when each client-visible business rule from `PRD.md` appears in plain text on the endpoints it affects: the default status, rating only on a completed item, a completed item requires a rating, a rating cannot be cleared directly, leaving `completed` clears the rating and completion date, the server sets the completion date and clients cannot, dates are ISO 8601, the title limits, the list defaults and limits.
- Done when every request body and every typical response has an example, and media examples use titles from the seed data.

**Swagger UI and the raw description**

- Done when `GET /docs` serves a Swagger UI page that renders `docs/openapi.yaml`.
- Done when `GET /docs/openapi.yaml` returns the description as served text, ready for client generation tools.
- Done when both open without a session, in every environment, production included.
- Done when "Try it out" sends real requests to the same server, and after a successful login from the page, the `/media` requests from the page are authenticated by the session cookie with no extra setup.

**Staying in step with the code**

- Done when `npm test` fails if the server has a route the description lacks, if the description has a route the server lacks, or if the description is not a valid OpenAPI document.
- Done when `CLAUDE.md` tells agents that a change to an endpoint updates `docs/openapi.yaml` in the same commit.

## Edge cases

- **Another user's item** is described only as 404 "not found", identical to a missing item, so the description reveals no way to learn that it exists (rule 9).
- **A rating of `null`** in an update is a validation error (rule 4), described on the update endpoint.
- **Completing an item again** sets a new completion date; an item that stays completed keeps its date (rule 6).
- **"Try it out" with no session** shows the 401 response the description documents.
- **A query parameter labelled "not implemented yet"** (type filter, title search, sort) is listed in full; the label tells the reader the server ignores or rejects it today. The sync test checks routes only, so such a parameter keeps it green.
- **Duplicate detection** is described by title and type: the same title with a different type is allowed (rule 8).
- **Case in duplicate titles** counts: "dune" (book) and "Dune" (book) are different items, and creating one beside the other succeeds.

## Out of scope

- Making the server follow the **[change]** rules of `PRD.md`; this task only labels them.
- Documenting "log out of all sessions" (rule 16); it joins the description once its open questions in `PRD.md` are settled.
- Generating the description from the code's schemas.
- Checking real responses against the schemas in the description.
- API versioning such as `/v1`, and generating a client for the frontend.
- Changing the error format or any existing endpoint behaviour.

## Decisions

Settled by the user on 2026-12-17:

- **Status codes**: each endpoint lists its success response and the 400, 401, 404 and 409 responses that apply to it. 500 is not listed per endpoint; the top-level description says any endpoint can return 500 `{ "message": "Internal server error" }`.
- **409 message**: `A media item with this title and type already exists`.
- **"Not implemented yet" label**: the element's `description` starts with `**Not implemented yet.**`, and the same element carries `x-not-implemented: true`. The sync test checks that the two always appear together.

Made during implementation on 2026-12-17:

- **Sort parameters**: `PRD.md` names no parameters for rule 20, so the description uses `sort` (an item field, default `createdAt`) and `order` (`asc` or `desc`, default `desc`). The task that implements sorting keeps these names or changes the description with it.
- **No example on labelled query parameters**: Swagger UI fills a parameter's example into "Try it out", which would send a filter the server ignores and suggest the list was filtered. Labelled parameters carry no `example`.
- **Sync test scope**: besides routes and validity, the test fails when the app mounts a router outside `apiRouters` in `src/app.ts`, or when a label and its `x-not-implemented` flag appear without each other. It sets no minimum number of labels, so it stays green once every rule is implemented.
- **Served files**: `/docs/assets` serves only `swagger-ui.css` and `swagger-ui-bundle.js`; the rest of `swagger-ui-dist` (its demo page, `package.json`, source maps) is not served. The package's install analytics are off (`scarfSettings` in `package.json`).
