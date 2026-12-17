# Spec: Sort the media list

ROADMAP task: "sort the media list by any field" (first named "sort the media list by rating"; the user widened it to every field of `PRD.md` rule 20). Sources: `PRD.md` and the user's answers of 2026-12-17.

## Goal

A client asks `GET /media` for the user's items in a chosen order: by any item field, ascending or descending. The order stays stable from page to page. Without a choice, the list stays newest first, as it is today.

## Behaviour

**Parameters**

- Done when `sort` accepts exactly one of `title`, `type`, `status`, `rating`, `completedAt`, `createdAt`, `updatedAt`, and `order` accepts `asc` or `desc`.
- Done when a missing `sort` means `createdAt`, and a missing `order` means `desc` for every field. A request with neither returns the list newest first, as today.
- Done when `order` without `sort` applies to `createdAt`: `?order=asc` returns the oldest items first.

**Order of values**

- Done when `rating`, `completedAt`, `createdAt` and `updatedAt` sort by value: lowest or earliest first for `asc`, highest or latest first for `desc`.
- Done when `title` sorts alphabetically, ignoring case in every alphabet: "dune", "Dune" and "Zelda" come in that order for `asc`, and "відьмак" and "Відьмак" are neighbours.
- Done when titles follow natural alphabetical order across alphabets: an accented letter sorts beside its base letter ("Élan" between "Dune" and "Zelda"), digits and punctuation come before letters, and Latin titles come before Cyrillic ones for `asc`.
- Done when `status` sorts in lifecycle order: `planned`, `in_progress`, `completed` for `asc`, and the reverse for `desc`.
- Done when `type` sorts alphabetically: `book`, `game`, `movie`, `series` for `asc`, and the reverse for `desc`.

**Empty values**

- Done when items with no value in the sort field (`rating` or `completedAt` on an item that is not completed) come last, after every item that has a value, for both `asc` and `desc`.

**Ties**

- Done when items with the same value in the sort field come newest first, by `createdAt` and then by `id`, whatever `order` is. Empty values count as the same value, so the items at the end are newest first too.
- Done when paging through a sorted list with no changes in between returns every item exactly once.

**Together with the rest of the list**

- Done when sorting works together with the `status` filter and pagination: the server filters, then sorts, then takes the page. `totalItems` and `totalPages` do not depend on the sort.
- Done when every user sees only their own items in any sort order (rule 9).
- Done when the list response states the applied `sort` and `order` beside `page` and `perPage`, with defaults filled in: a request with neither returns `"sort": "createdAt", "order": "desc"`.

**Errors**

- Done when an invalid `sort` or `order` returns 400 with the validation error shape `{ message, errors: { sort: [...] } }` (or `order`), like an invalid `status` today. Values are compared exactly, case included. A parameter given more than once (`?sort=rating&sort=title`) is also a 400.

**API description**

- Done when `sort` and `order` in `docs/openapi.yaml` lose the "not implemented yet" label and describe the behaviour above: allowed values, defaults, where empty values go, the order of ties, `title`, `status` and `type` order, the `sort` and `order` fields of the response, and the 400 response.

## Edge cases

- **`sort=Rating`**, **`order=DESC`**: 400. Case counts.
- **Empty value** (`sort=`, `order=`): 400.
- **A comma list** (`sort=status,rating`): 400. It is not an allowed value.
- **A repeated parameter** (`sort=rating&sort=title`, `order=asc&order=desc`): 400.
- **A field outside rule 20** (`sort=id`, `sort=userId`): 400.
- **`sort=rating` on a list with no completed items**: every item has an empty rating, so the list comes newest first.
- **`sort=rating&status=completed`**: every item has a rating, so the list has no empty values at the end.
- **Titles that differ only in case** ("Dune" and "dune", both books): neighbours in the list, newest first.
- **A page past the end** with a sort: an empty `items` array, as without a sort.

## Out of scope

- Sorting by several fields at once.
- The type filter (rule 18) and title search (rule 19). They keep their "not implemented yet" labels in `docs/openapi.yaml`.
- Sorting by fields outside rule 20, such as `id`.
- Remembering a user's chosen sort; the client sends `sort` and `order` with every request.

## Open questions

None. The user settled the last four on 2026-12-17:

- A repeated parameter is a 400.
- Title order ignores case in every alphabet and follows natural alphabetical order across alphabets.
- The response states the applied `sort` and `order`.
- The ROADMAP task is renamed to "sort the media list by any field".

## Decisions

Made during implementation on 2026-12-17:

- **Title order does not depend on the server**: titles are compared with a collation pinned to the `en` locale. Without it the order followed the server's own locale: Cyrillic came first under `uk_UA`, and "Ä" came after "Z" under `sv_SE`.
- **Where the sorting happens**: SQLite sorts and pages every field except `title`, as the list did before sorting. `status` is stored as text, and its alphabetical order is the lifecycle order reversed, so its direction is flipped. SQLite cannot order titles across alphabets, so for `title` the server loads only the id, title and creation date of the matching items, sorts them in memory, then reads the page's items by id. The first version loaded and sorted whole items in memory for every field; the code review found that every request then read the user's entire list.
