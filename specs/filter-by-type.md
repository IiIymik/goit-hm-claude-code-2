# Spec: Filter the media list by type

ROADMAP task: "filter the media list by type". Sources: `PRD.md` (rules 9, 17, 18) and the user's answers of 2026-12-17.

## Goal

A client asks `GET /media` for only the user's items of one type (`book`, `movie`, `series` or `game`), alone or together with the `status` filter. Today the server ignores `type`.

## Behaviour

**Parameter**

- Done when `type` accepts exactly one of `book`, `movie`, `series`, `game`, and the list holds only the user's items of that type.
- Done when a request without `type` returns items of every type, as today.

**Together with the rest of the list**

- Done when `type` and `status` work together: `?type=book&status=completed` returns only completed books. Each works alone too (rule 18).
- Done when filtering comes before sorting and paging: `totalItems` and `totalPages` count only the items that match the filters, and `sort`, `order`, `page` and `perPage` behave as without `type`.
- Done when every user sees only their own items of that type (rule 9).
- Done when the response keeps its current shape: it does not state the applied `type`, just as it does not state `status`.
- Done when a filter that matches nothing returns 200 with an empty `items` array, `totalItems: 0` and `totalPages: 0`.

**Errors**

- Done when an invalid `type` returns 400 with the validation error shape `{ message, errors: { type: [...] } }`, like an invalid `status` today. Values are compared exactly, case included.

**API description**

- Done when `type` in `docs/openapi.yaml` loses the "not implemented yet" label and describes the behaviour above: allowed values, the combination with `status`, the effect on `totalItems` and `totalPages`, and the 400 response.

## Edge cases

- **Unknown type** (`type=anime`): 400.
- **Another case** (`type=Movie`, `type=BOOK`): 400.
- **Empty value** (`type=`): 400. Leaving `type` out is how a client asks for every type.
- **A repeated parameter** (`type=movie&type=series`): 400.
- **A comma list** (`type=movie,series`): 400. It is not an allowed value.
- **A type the user has no items of**: 200 with an empty list.
- **A page past the end** with a filter: an empty `items` array, as without a filter.
- **`type` with a sort** (`type=book&sort=title`): only books, in title order.

## Out of scope

- Title search (rule 19). `search` keeps its "not implemented yet" label in `docs/openapi.yaml`.
- Several types in one request.
- Item counts per type in the response.
- Remembering a user's chosen filter; the client sends `type` with every request.

## Decisions

- When both `type` and `status` are invalid in one request, the 400 lists errors for both fields (user's answer of 2026-12-17).
