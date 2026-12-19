import { readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { defineConfig, type Plugin } from "vite";

export default defineConfig(({ command, isPreview }) => {
  const debatePath = command === "serve" && !isPreview ? process.env.REASONTRACKER_DEBATE : undefined;
  if (debatePath && !isAbsolute(debatePath)) {
    throw new Error("REASONTRACKER_DEBATE must be an absolute file path.");
  }
  return {
    base: "./",
    define: { __CONFIGURED_DEBATE__: JSON.stringify(Boolean(debatePath)) },
    plugins: debatePath ? [configuredDebate(debatePath)] : [],
  };
});

function configuredDebate(path: string): Plugin {
  return {
    name: "configured-debate",
    configureServer(server) {
      server.middlewares.use("/__configured-debate", async (request, response, next) => {
        if (request.method !== "GET") {
          next();
          return;
        }
        try {
          const contents = await readFile(path, "utf8");
          response.setHeader("Content-Type", "application/json; charset=utf-8");
          response.setHeader("Cache-Control", "no-store");
          response.end(contents);
        } catch (error) {
          response.statusCode = 500;
          response.end(error instanceof Error ? error.message : String(error));
        }
      });
    },
  };
}
