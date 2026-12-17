import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "../app.ts";
import { prisma } from "../db/prisma.ts";

function titlesOf(body: unknown): string[] {
  return (body as { items: { title: string }[] }).items.map((i) => i.title);
}

// An agent keeps the session cookie between requests, like a browser.
let agent = request.agent(app);

beforeEach(async () => {
  // Sessions and media items are deleted together with their user.
  await prisma.user.deleteMany();

  agent = request.agent(app);
  await agent
    .post("/auth/register")
    .send({ email: "user@example.com", password: "password123" });
});

describe("POST /media", () => {
  it("creates an item with the planned status by default", async () => {
    const res = await agent
      .post("/media")
      .send({ title: "Dune", type: "book" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: "Dune",
      type: "book",
      status: "planned",
      rating: null,
      completedAt: null,
    });
  });

  it("sets the completion date when creating a completed item", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed", rating: 5 });

    const item = await prisma.mediaItem.findFirstOrThrow();
    expect(item.completedAt).toBeInstanceOf(Date);
  });

  it("rejects an item without a title", async () => {
    const res = await agent.post("/media").send({ type: "book" });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.title");
  });
});

describe("GET /media/:id", () => {
  it("returns an item by id", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: item.id, title: "Dune" });
  });

  it("returns 404 for an item that does not exist", async () => {
    const res = await agent.get("/media/999999");

    expect(res.status).toBe(404);
  });
});

describe("PATCH /media/:id", () => {
  it("updates the title of an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent
      .patch(`/media/${item.id}`)
      .send({ title: "Dune Messiah" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: "Dune Messiah", type: "book" });
  });

  it("rejects an empty update", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({});

    expect(res.status).toBe(400);
  });
});

describe("DELETE /media/:id", () => {
  it("deletes an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(204);
    expect(await prisma.mediaItem.count()).toBe(0);
  });
});

describe("GET /media", () => {
  it("returns 401 without a session", async () => {
    const res = await request(app).get("/media");

    expect(res.status).toBe(401);
  });

  it("lists the newest items first by default", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Third" }, { title: "Second" }, { title: "First" }],
    });
  });

  it("filters items by status", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed" });
    await agent
      .post("/media")
      .send({ title: "Hades", type: "game", status: "planned" });

    const res = await agent.get("/media?status=completed");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });

  it("filters items by type", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    await agent.post("/media").send({ title: "Hades", type: "game" });
    await agent.post("/media").send({ title: "Alien", type: "movie" });

    const filtered = await agent.get("/media?type=book");
    const all = await agent.get("/media");

    expect(filtered.status).toBe(200);
    expect(filtered.body).toMatchObject({
      items: [{ title: "Dune", type: "book" }],
      totalItems: 1,
      totalPages: 1,
    });
    expect(all.body).toMatchObject({ totalItems: 3 });
  });

  it("filters items by type and status together", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed", rating: 5 });
    await agent.post("/media").send({ title: "Emma", type: "book" });
    await agent
      .post("/media")
      .send({ title: "Hades", type: "game", status: "completed", rating: 4 });

    const res = await agent.get("/media?type=book&status=completed");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });

  it("filters by type, then sorts and pages", async () => {
    for (const title of ["c", "A", "b"]) {
      await agent.post("/media").send({ title, type: "book" });
    }
    await agent.post("/media").send({ title: "a game", type: "game" });

    const first = await agent.get(
      "/media?type=book&sort=title&order=asc&perPage=2&page=1",
    );
    const second = await agent.get(
      "/media?type=book&sort=title&order=asc&perPage=2&page=2",
    );
    const pastEnd = await agent.get("/media?type=book&perPage=2&page=3");

    expect(first.body).toMatchObject({ totalItems: 3, totalPages: 2 });
    expect(titlesOf(first.body)).toEqual(["A", "b"]);
    expect(titlesOf(second.body)).toEqual(["c"]);
    expect(pastEnd.status).toBe(200);
    expect(pastEnd.body).toMatchObject({ items: [], totalItems: 3 });
  });

  it("returns an empty list for a type the user has no items of", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });

    const res = await agent.get("/media?type=game");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ items: [], totalItems: 0, totalPages: 0 });
  });

  it("does not state the applied type in the response", async () => {
    const res = await agent.get("/media?type=book");

    expect(Object.keys(res.body as object).sort()).toEqual([
      "items",
      "order",
      "page",
      "perPage",
      "sort",
      "totalItems",
      "totalPages",
    ]);
  });

  it("reports both an invalid type and an invalid status", async () => {
    const res = await agent.get("/media?type=anime&status=done");

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.type");
    expect(res.body).toHaveProperty("errors.status");
  });

  it("returns the requested page with the totals", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media?page=2&perPage=2");

    expect(res.body).toMatchObject({
      items: [{ title: "First" }],
      page: 2,
      perPage: 2,
      totalItems: 3,
      totalPages: 2,
    });
  });

  it("rejects an invalid page number", async () => {
    const res = await agent.get("/media?page=0");

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.page");
  });

  it("states the applied sort and order, with defaults", async () => {
    const res = await agent.get("/media");

    expect(res.body).toMatchObject({ sort: "createdAt", order: "desc" });
  });

  it("applies order without sort to createdAt", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    // Two requests can share a millisecond; make the age difference explicit.
    await prisma.mediaItem.updateMany({
      where: { title: "First" },
      data: { createdAt: new Date("2026-01-01T00:00:00Z") },
    });

    const res = await agent.get("/media?order=asc");

    expect(res.body).toMatchObject({
      items: [{ title: "First" }, { title: "Second" }],
      sort: "createdAt",
      order: "asc",
    });
  });

  it("sorts by rating with empty ratings last", async () => {
    await agent.post("/media").send({ title: "Unrated", type: "book" });
    await agent
      .post("/media")
      .send({ title: "Good", type: "book", status: "completed", rating: 4 });
    await agent
      .post("/media")
      .send({ title: "Okay", type: "book", status: "completed", rating: 2 });

    const asc = await agent.get("/media?sort=rating&order=asc");
    const desc = await agent.get("/media?sort=rating&order=desc");

    expect(titlesOf(asc.body)).toEqual(["Okay", "Good", "Unrated"]);
    expect(titlesOf(desc.body)).toEqual(["Good", "Okay", "Unrated"]);
  });

  it("sorts status in lifecycle order", async () => {
    await agent.post("/media").send({ title: "P", type: "book" });
    await agent
      .post("/media")
      .send({ title: "C", type: "book", status: "completed", rating: 3 });
    await agent
      .post("/media")
      .send({ title: "I", type: "book", status: "in_progress" });

    const asc = await agent.get("/media?sort=status&order=asc");
    const desc = await agent.get("/media?sort=status&order=desc");

    expect(titlesOf(asc.body)).toEqual(["P", "I", "C"]);
    expect(titlesOf(desc.body)).toEqual(["C", "I", "P"]);
  });

  it("sorts type alphabetically", async () => {
    for (const type of ["series", "book", "movie", "game"]) {
      await agent.post("/media").send({ title: type, type });
    }

    const asc = await agent.get("/media?sort=type&order=asc");
    const desc = await agent.get("/media?sort=type&order=desc");

    expect(titlesOf(asc.body)).toEqual(["book", "game", "movie", "series"]);
    expect(titlesOf(desc.body)).toEqual(["series", "movie", "game", "book"]);
  });

  it("puts empty values last, newest first, in both directions", async () => {
    await agent.post("/media").send({ title: "Empty old", type: "book" });
    await agent
      .post("/media")
      .send({ title: "Done", type: "book", status: "completed", rating: 3 });
    await agent.post("/media").send({ title: "Empty new", type: "book" });
    // Two requests can share a millisecond; make the ages explicit.
    await prisma.mediaItem.updateMany({
      where: { title: "Empty old" },
      data: { createdAt: new Date("2026-01-01T00:00:00Z") },
    });
    await prisma.mediaItem.updateMany({
      where: { title: "Empty new" },
      data: { createdAt: new Date("2027-01-01T00:00:00Z") },
    });

    for (const query of [
      "sort=rating&order=asc",
      "sort=rating&order=desc",
      "sort=completedAt&order=asc",
      "sort=completedAt&order=desc",
    ]) {
      const res = await agent.get(`/media?${query}`);
      expect(titlesOf(res.body)).toEqual(["Done", "Empty new", "Empty old"]);
    }
  });

  it("pages through a list sorted by the database once per item", async () => {
    for (const rating of [3, 5, 3, 1, 5]) {
      await agent.post("/media").send({
        title: `R${rating}`,
        type: "book",
        status: "completed",
        rating,
      });
    }

    const ids = [];
    for (const page of [1, 2, 3]) {
      const res = await agent.get(
        `/media?sort=rating&order=desc&perPage=2&page=${page}`,
      );
      expect(res.body).toMatchObject({ totalItems: 5, totalPages: 3 });
      ids.push(
        ...(res.body as { items: { id: number }[] }).items.map((i) => i.id),
      );
    }

    expect(new Set(ids).size).toBe(5);
  });

  it("filters, sorts, then pages, returning every item once", async () => {
    for (const title of ["e", "B", "d", "A", "c"]) {
      await agent.post("/media").send({ title, type: "book" });
    }
    await agent
      .post("/media")
      .send({ title: "Done", type: "game", status: "completed", rating: 5 });

    const pages = [];
    for (const page of [1, 2, 3]) {
      const res = await agent.get(
        `/media?status=planned&sort=title&order=asc&perPage=2&page=${page}`,
      );
      expect(res.body).toMatchObject({ totalItems: 5, totalPages: 3 });
      pages.push(...titlesOf(res.body));
    }

    expect(pages).toEqual(["A", "B", "c", "d", "e"]);
  });

  it.each([
    ["sort=Rating", "sort"],
    ["order=DESC", "order"],
    ["sort=", "sort"],
    ["order=", "order"],
    ["sort=status,rating", "sort"],
    ["sort=id", "sort"],
    ["sort=userId", "sort"],
    ["sort=rating&sort=title", "sort"],
    ["order=asc&order=desc", "order"],
    ["type=anime", "type"],
    ["type=Movie", "type"],
    ["type=BOOK", "type"],
    ["type=", "type"],
    ["type=movie&type=series", "type"],
    ["type=movie,series", "type"],
  ])("rejects %s", async (query, field) => {
    const res = await agent.get(`/media?${query}`);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty(`errors.${field}`);
  });
});

describe("another user's items", () => {
  beforeEach(async () => {
    const otherAgent = request.agent(app);
    await otherAgent
      .post("/auth/register")
      .send({ email: "other@example.com", password: "password123" });
    await otherAgent.post("/media").send({ title: "Hades", type: "game" });
  });

  it("returns 404 when reading another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(404);
  });

  it("returns 404 and changes nothing when updating another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({ title: "Mine" });

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.findFirstOrThrow()).toEqual(item);
  });

  it("returns 404 and keeps the item when deleting another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.count()).toBe(1);
  });

  it("lists only the user's own items", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });

  it("lists only the user's own items of a type", async () => {
    await agent.post("/media").send({ title: "Celeste", type: "game" });

    const res = await agent.get("/media?type=game");

    expect(res.body).toMatchObject({
      items: [{ title: "Celeste" }],
      totalItems: 1,
    });
  });

  it("lists only the user's own items in any sort order", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });

    const res = await agent.get("/media?sort=title&order=asc");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });
});
