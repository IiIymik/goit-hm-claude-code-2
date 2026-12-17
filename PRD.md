# PRD: mediateka-api

## Product

A backend where a person keeps a personal list of books, movies, series and games: what they plan to read, watch or play, what they are in the middle of, and what they finished, with a rating. A frontend will use it later; until then it is used through the HTTP API. Every user sees only their own list.

## Features

**Accounts and sessions**

- Register with email and password. Registering also signs the user in.
- Log in and log out. Get the current user.
- Sessions are kept in an httpOnly cookie.
- Planned: log out of all sessions on every device.

**Media list**

- Create, read, update and delete items. An item has a title, a type (book, movie, series, game), a status (planned, in progress, completed), a rating and a completion date.
- The list is paginated, newest first, and can be filtered by status.
- Planned: filter by type, search by title, and sort by any field.

## Business rules

Status **[change]** marks a rule the code does not follow yet.

**Rating and completion**

1. The status defaults to `planned`.
2. Only a completed item can have a rating. A rating is a whole number from 1 to 5.
3. **[change]** A completed item must have a rating. Completing an item without one is a validation error.
4. A rating cannot be cleared to null directly. It is removed only when the item leaves `completed`.
5. When an item leaves `completed`, its rating and completion date are cleared.
6. The server sets the completion date when an item becomes completed. If the item is completed again later, the date is set anew. An item that stays completed keeps its date. Clients cannot set the date; dates go out in ISO 8601.

**Items**

7. A title is 1 to 100 characters, with surrounding whitespace trimmed.
8. **[change]** A user cannot have two items with the same title and type; creating or renaming into such a pair is rejected. The same title with a different type is allowed (the seed has "Dune" as a movie and a book).
9. An item belongs to one user. Another user's item behaves as if it does not exist (404).
10. Requests with unknown fields are rejected.

**Accounts**

11. Emails are unique and stored in lower case.
12. **[change]** Emails are trimmed, then checked with Zod's built-in email format.
13. **[change]** A password is at least 8 characters and at most 72 bytes in UTF-8. bcrypt ignores everything after 72 bytes, so a longer password would protect no more than its first 72 bytes. There are no character-class rules, following NIST SP 800-63B.
14. A failed login says "Invalid email or password" and does not reveal whether the email exists.
15. **[change]** A session lasts 3 days (the code has 7).
16. **[change]** A user can end all of their active sessions at once.

**List**

17. `perPage` defaults to 20, with a maximum of 100.
18. **[change]** The list can be filtered by status and by type, together or separately.
19. **[change]** Title search is a partial match that ignores case.
20. **[change]** The list can be sorted by any item field (`title`, `type`, `status`, `rating`, `completedAt`, `createdAt`, `updatedAt`), ascending or descending. The default is newest first (`createdAt` descending).

## Open questions

- **Duplicates**: does the title comparison ignore case, i.e. is "dune" (book) a duplicate of "Dune" (book)?
- **Log out of all sessions**:
  - What is the endpoint?
  - Does it also end the current session?
  - Should changing a password trigger it?
