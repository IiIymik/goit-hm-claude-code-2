import { describe, expect, it } from "vitest";
import { compareTitles, sqlOrderBy, titleCollator } from "./media-sort.ts";

type Row = Parameters<ReturnType<typeof compareTitles>>[0];

let nextId = 1;

// Each new row is one minute newer than the previous one.
function row(title: string, createdAt?: Date): Row {
  const id = nextId++;
  return {
    id,
    title,
    createdAt: createdAt ?? new Date(Date.UTC(2026, 0, 1, 0, id)),
  };
}

function sortedTitles(rows: Row[], order: "asc" | "desc"): string[] {
  return [...rows].sort(compareTitles(order)).map((r) => r.title);
}

describe("compareTitles", () => {
  it("sorts titles alphabetically, ignoring case, newest first on ties", () => {
    const rows = [row("Zelda"), row("Dune"), row("dune")];

    expect(sortedTitles(rows, "asc")).toEqual(["dune", "Dune", "Zelda"]);
    expect(sortedTitles(rows, "desc")).toEqual(["Zelda", "dune", "Dune"]);
  });

  it("sorts titles in natural order across alphabets", () => {
    const rows = [
      row("Відьмак"),
      row("Zelda"),
      row("Élan"),
      row("Dune"),
      row("1984"),
      row('"Hello"'),
      row("Atlas"),
      row("відьмак"),
    ];

    expect(sortedTitles(rows, "asc")).toEqual([
      '"Hello"',
      "1984",
      "Atlas",
      "Dune",
      "Élan",
      "Zelda",
      "відьмак",
      "Відьмак",
    ]);
  });

  it("breaks ties of the same time by id, highest first", () => {
    const sameTime = new Date("2026-03-01");
    const rows = [row("Dune", sameTime), row("dune", sameTime)];

    expect(sortedTitles(rows, "asc")).toEqual(["dune", "Dune"]);
  });

  it("orders titles the same whatever the server's locale is", () => {
    expect(titleCollator.resolvedOptions().locale).toBe("en");
  });
});

describe("sqlOrderBy", () => {
  it("flips the direction for status, whose text order is reversed", () => {
    expect(sqlOrderBy("status", "asc")[0]).toEqual({ status: "desc" });
  });

  it("puts empty ratings and completion dates last", () => {
    expect(sqlOrderBy("rating", "desc")[0]).toEqual({
      rating: { sort: "desc", nulls: "last" },
    });
  });

  it("breaks ties newest first whatever the order", () => {
    expect(sqlOrderBy("type", "asc").slice(1)).toEqual([
      { createdAt: "desc" },
      { id: "desc" },
    ]);
  });
});
