import createError from "http-errors";
import { Prisma } from "../../generated/prisma/client.ts";
import { prisma } from "../db/prisma.ts";
import { applyCompletionRule } from "./completion-rule.ts";
import { compareTitles, sqlOrderBy } from "./media-sort.ts";
import type {
  CreateMediaInput,
  MediaSortField,
  MediaStatusValue,
  MediaTypeValue,
  SortOrder,
  UpdateMediaInput,
} from "./media.schema.ts";

const MEDIA_NOT_FOUND = "Media item not found";

const mediaSelect = {
  id: true,
  title: true,
  type: true,
  status: true,
  rating: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.MediaItemSelect;

export type MediaItem = Prisma.MediaItemGetPayload<{
  select: typeof mediaSelect;
}>;

type ListParams = {
  status?: MediaStatusValue;
  type?: MediaTypeValue;
  sort: MediaSortField;
  order: SortOrder;
  page: number;
  perPage: number;
};

type MediaPage = {
  items: MediaItem[];
  page: number;
  perPage: number;
  sort: MediaSortField;
  order: SortOrder;
  totalItems: number;
  totalPages: number;
};

// The server filters, then sorts, then takes the page. Every field but
// `title` is sorted and paged by the database. Titles need a collation
// SQLite lacks: only the id, title and createdAt of the matching items are
// loaded and sorted in memory, then the page's items are read by id.
export async function list(
  userId: number,
  { status, type, sort, order, page, perPage }: ListParams,
): Promise<MediaPage> {
  const where = { userId, status, type };
  const skip = (page - 1) * perPage;
  let items: MediaItem[];
  let totalItems: number;

  if (sort === "title") {
    const rows = await prisma.mediaItem.findMany({
      where,
      select: { id: true, title: true, createdAt: true },
    });
    rows.sort(compareTitles(order));
    const pageIds = rows.slice(skip, skip + perPage).map((row) => row.id);
    const pageItems = await prisma.mediaItem.findMany({
      where: { id: { in: pageIds }, userId },
      select: mediaSelect,
    });
    const byId = new Map(pageItems.map((item) => [item.id, item]));
    // An item deleted between the two queries is left out.
    items = pageIds.flatMap((id) => byId.get(id) ?? []);
    totalItems = rows.length;
  } else {
    [items, totalItems] = await Promise.all([
      prisma.mediaItem.findMany({
        where,
        select: mediaSelect,
        orderBy: sqlOrderBy(sort, order),
        skip,
        take: perPage,
      }),
      prisma.mediaItem.count({ where }),
    ]);
  }

  return {
    items,
    page,
    perPage,
    sort,
    order,
    totalItems,
    totalPages: Math.ceil(totalItems / perPage),
  };
}

export async function getById(userId: number, id: number): Promise<MediaItem> {
  const item = await prisma.mediaItem.findFirst({
    where: { id, userId },
    select: mediaSelect,
  });
  if (item === null) {
    throw createError(404, MEDIA_NOT_FOUND);
  }
  return item;
}

export async function create(
  userId: number,
  input: CreateMediaInput,
): Promise<MediaItem> {
  const now = new Date();
  const state = applyCompletionRule(null, input, now);
  return prisma.mediaItem.create({
    data: {
      title: input.title,
      type: input.type,
      ...state,
      userId,
      createdAt: now,
    },
    select: mediaSelect,
  });
}

export async function update(
  userId: number,
  id: number,
  input: UpdateMediaInput,
): Promise<MediaItem> {
  const current = await getById(userId, id);
  const state = applyCompletionRule(current, input, new Date());
  try {
    return await prisma.mediaItem.update({
      where: { id, userId },
      data: { title: input.title, type: input.type, ...state },
      select: mediaSelect,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw createError(404, MEDIA_NOT_FOUND);
    }
    throw error;
  }
}

export async function remove(userId: number, id: number): Promise<void> {
  const { count } = await prisma.mediaItem.deleteMany({
    where: { id, userId },
  });
  if (count === 0) {
    throw createError(404, MEDIA_NOT_FOUND);
  }
}
