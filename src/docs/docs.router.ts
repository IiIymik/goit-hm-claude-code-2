import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Router } from "express";

export const OPENAPI_PATH = join(
  import.meta.dirname,
  "..",
  "..",
  "docs",
  "openapi.yaml",
);

// The package's entry loads the whole browser bundle, so only its folder is
// resolved here.
const swaggerUiDir = dirname(
  fileURLToPath(import.meta.resolve("swagger-ui-dist/package.json")),
);

// Absolute asset paths, so the page works at both /docs and /docs/.
const swaggerUiPage = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>mediateka-api docs</title>
    <link rel="stylesheet" href="/docs/assets/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/docs/assets/swagger-ui-bundle.js"></script>
    <script>
      window.ui = SwaggerUIBundle({
        url: "/docs/openapi.yaml",
        dom_id: "#swagger-ui",
        withCredentials: true,
      });
    </script>
  </body>
</html>
`;

// Public in every environment: the docs need no session.
export const docsRouter = Router();

docsRouter.get("/", (_req, res) => {
  res.type("html").send(swaggerUiPage);
});

docsRouter.get("/openapi.yaml", (_req, res) => {
  res.type("text/yaml; charset=utf-8").sendFile(OPENAPI_PATH);
});

// Only the files the page loads: the package also holds a demo page, its
// package.json and source maps, which are not served.
const SWAGGER_UI_ASSETS = ["swagger-ui.css", "swagger-ui-bundle.js"];

for (const asset of SWAGGER_UI_ASSETS) {
  docsRouter.get(`/assets/${asset}`, (_req, res) => {
    res.sendFile(join(swaggerUiDir, asset));
  });
}
