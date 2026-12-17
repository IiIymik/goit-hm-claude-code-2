import { readFile } from "node:fs/promises";
import { compileErrors, validate } from "@readme/openapi-parser";
import type { Router } from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { apiRouters, app } from "../app.ts";
import { OPENAPI_PATH, docsRouter } from "./docs.router.ts";

const LABEL = "**Not implemented yet.**";
const HTTP_METHODS = new Set([
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
]);

type Layer = {
  handle: unknown;
  route?: { path: unknown; methods: Record<string, boolean> };
};

function layersOf(router: Router): Layer[] {
  return router.stack as Layer[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

// "GET /media/{id}" for every route of the API routers.
function serverRoutes(): string[] {
  const routes: string[] = [];
  for (const [mountPath, router] of Object.entries(apiRouters)) {
    for (const layer of layersOf(router)) {
      if (layer.route === undefined) {
        continue;
      }
      const routePath = String(layer.route.path);
      const path = (mountPath + (routePath === "/" ? "" : routePath)).replace(
        /:(\w+)/g,
        "{$1}",
      );
      for (const [method, enabled] of Object.entries(layer.route.methods)) {
        if (enabled) {
          routes.push(`${method.toUpperCase()} ${path}`);
        }
      }
    }
  }
  return routes.sort();
}

function documentedRoutes(document: Record<string, unknown>): string[] {
  const routes: string[] = [];
  const paths = isRecord(document["paths"]) ? document["paths"] : {};
  for (const [path, item] of Object.entries(paths)) {
    if (!isRecord(item)) {
      continue;
    }
    for (const method of Object.keys(item)) {
      if (HTTP_METHODS.has(method)) {
        routes.push(`${method.toUpperCase()} ${path}`);
      }
    }
  }
  return routes.sort();
}

// Every object in the document, with its location, for checking labels.
function* objectsIn(
  value: unknown,
  location = "#",
): Generator<[string, Record<string, unknown>]> {
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      yield* objectsIn(item, `${location}/${index}`);
    }
  } else if (isRecord(value)) {
    yield [location, value];
    for (const [key, item] of Object.entries(value)) {
      yield* objectsIn(item, `${location}/${key}`);
    }
  }
}

async function loadDocument(): Promise<Record<string, unknown>> {
  const document: unknown = parse(await readFile(OPENAPI_PATH, "utf8"));
  if (!isRecord(document)) {
    throw new Error("docs/openapi.yaml is not an object");
  }
  return document;
}

describe("docs/openapi.yaml", () => {
  it("is a valid OpenAPI document", async () => {
    const result = await validate(OPENAPI_PATH);
    expect(result.valid, compileErrors(result)).toBe(true);
  });

  it("describes exactly the routes the server has", async () => {
    expect(documentedRoutes(await loadDocument())).toEqual(serverRoutes());
  });

  it("knows every router the app mounts", () => {
    const known = new Set<unknown>([...Object.values(apiRouters), docsRouter]);
    for (const layer of layersOf(app.router as Router)) {
      expect(layer.route, "a route registered on the app itself").toBe(
        undefined,
      );
      const handle = layer.handle;
      if (isRecord(handle) || typeof handle === "function") {
        if ("stack" in handle) {
          expect(known.has(handle), "a router mounted outside apiRouters").toBe(
            true,
          );
        }
      }
    }
  });

  // No minimum count: the last label goes away once every rule is implemented.
  it("labels every not-implemented rule in both ways", async () => {
    for (const [location, object] of objectsIn(await loadDocument())) {
      const flagged = object["x-not-implemented"] === true;
      const description = object["description"];
      const hasLabel =
        typeof description === "string" && description.startsWith(LABEL);
      expect(hasLabel, `label text and flag differ at ${location}`).toBe(
        flagged,
      );
    }
  });
});

describe("GET /docs", () => {
  it("serves the Swagger UI page without a session", async () => {
    const res = await request(app).get("/docs");

    expect(res.status).toBe(200);
    expect(res.type).toBe("text/html");
    expect(res.text).toContain('url: "/docs/openapi.yaml"');
  });

  it("serves the Swagger UI assets", async () => {
    const res = await request(app).get("/docs/assets/swagger-ui-bundle.js");

    expect(res.status).toBe(200);
  });

  it.each(["index.html", "swagger-initializer.js", "package.json"])(
    "does not serve the package file %s",
    async (file) => {
      const res = await request(app).get(`/docs/assets/${file}`);

      expect(res.status).toBe(404);
    },
  );

  it("serves the raw description without a session", async () => {
    const res = await request(app).get("/docs/openapi.yaml");

    expect(res.status).toBe(200);
    expect(res.type).toBe("text/yaml");
    expect(res.text).toBe(await readFile(OPENAPI_PATH, "utf8"));
  });
});
