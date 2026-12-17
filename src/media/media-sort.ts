import type { Prisma } from "../../generated/prisma/client.ts";
import type { MediaSortField, SortOrder } from "./media.schema.ts";

// Ties, empty values included, come newest first whatever the order.
const NEWEST_FIRST = [
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.MediaItemOrderByWithRelationInput[];

const flip = (order: SortOrder): SortOrder =>
  order === "asc" ? "desc" : "asc";

// The database order for every field but `title`. `status` is stored as
// text, and its alphabetical order (completed, in_progress, planned) is the
// lifecycle order reversed, so the direction is flipped.
export function sqlOrderBy(
  sort: Exclude<MediaSortField, "title">,
  order: SortOrder,
): Prisma.MediaItemOrderByWithRelationInput[] {
  switch (sort) {
    case "status":
      return [{ status: flip(order) }, ...NEWEST_FIRST];
    // Empty values last in both directions.
    case "rating":
      return [{ rating: { sort: order, nulls: "last" } }, ...NEWEST_FIRST];
    case "completedAt":
      return [{ completedAt: { sort: order, nulls: "last" } }, ...NEWEST_FIRST];
    case "type":
      return [{ type: order }, ...NEWEST_FIRST];
    case "createdAt":
      return [{ createdAt: order }, ...NEWEST_FIRST];
    case "updatedAt":
      return [{ updatedAt: order }, ...NEWEST_FIRST];
  }
}

// Natural alphabetical order across alphabets (punctuation and digits
// first, then Latin, then Cyrillic), case ignored, accented letters beside
// their base letter. SQLite has no such collation, so titles are sorted in
// memory. The locale is pinned: "und" or no locale would fall back to the
// server's own locale (Cyrillic first under uk_UA, "Ä" after "Z" under
// sv_SE).
export const titleCollator = new Intl.Collator("en", {
  sensitivity: "accent",
});

type TitleRow = { id: number; title: string; createdAt: Date };

export function compareTitles(order: SortOrder) {
  const direction = order === "asc" ? 1 : -1;
  return (a: TitleRow, b: TitleRow): number =>
    titleCollator.compare(a.title, b.title) * direction ||
    b.createdAt.getTime() - a.createdAt.getTime() ||
    b.id - a.id;
}
